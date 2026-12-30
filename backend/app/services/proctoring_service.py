"""
Proctoring Policy & Integrity Scoring Service

Enforces server-authoritative classification for proctoring telemetry:
- Separates technical interruptions from behavioral/integrity signals
- Prevents frontend severity/score manipulation
- Deduplicates burst events within a cooldown window
- deterministically recomputes reproducible integrity scores from persisted events
"""

from datetime import datetime, timedelta
import hashlib
from typing import Any

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.interview import Interview
from app.models.interview_event import InterviewEvent

DEDUP_WINDOW_SECONDS = 15

# Canonical event policy: event_type -> (category, canonical_severity, base_penalty)
PROCTORING_EVENT_POLICY: dict[str, tuple[str, str, float]] = {
    # Technical / hardware / network interruptions (never penalized as misconduct)
    "CAMERA_INTERRUPTED": ("technical_interruption", "low", 0.0),
    "MICROPHONE_INTERRUPTED": ("technical_interruption", "low", 0.0),
    "SCREEN_SHARE_STOPPED": ("technical_interruption", "low", 0.0),
    "NETWORK_INTERRUPTED": ("technical_interruption", "low", 0.0),
    "WEBSOCKET_DISCONNECTED": ("technical_interruption", "low", 0.0),
    # Informational lifecycle records
    "CONSENT_GRANTED": ("informational", "informational", 0.0),
    "PREFLIGHT_PASSED": ("informational", "informational", 0.0),
    "PROCTORING_INITIALIZED": ("informational", "informational", 0.0),
    "FULLSCREEN_ENTERED": ("informational", "informational", 0.0),
    "WINDOW_FOCUS_RESTORED": ("informational", "informational", 0.0),
    # Attention / browser focus signals
    "PAGE_VISIBILITY_CHANGED": ("attention_signal", "low", 3.0),
    "WINDOW_FOCUS_CHANGED": ("attention_signal", "low", 2.0),
    "FULLSCREEN_EXITED": ("attention_signal", "medium", 5.0),
    "POSSIBLE_OFF_SCREEN_ATTENTION": ("attention_signal", "low", 2.5),
    "EXTENDED_SILENCE": ("attention_signal", "low", 0.0),
    "FACE_NOT_DETECTED": ("attention_signal", "medium", 4.0),
    "CANDIDATE_LEFT_FRAME": ("attention_signal", "medium", 5.0),
    # Higher-priority multi-person / external voice signals (still strictly advisory)
    "MULTIPLE_FACES_DETECTED": ("integrity_signal", "high", 12.0),
    "MULTIPLE_VOICES_DETECTED": ("integrity_signal", "high", 12.0),
}

# Legacy lowercase aliases mapped cleanly to canonical uppercase keys
LEGACY_EVENT_ALIASES: dict[str, str] = {
    "TAB_SWITCH": "PAGE_VISIBILITY_CHANGED",
    "FOCUS_LOST": "WINDOW_FOCUS_CHANGED",
    "NO_FACE": "FACE_NOT_DETECTED",
    "MULTIPLE_FACES": "MULTIPLE_FACES_DETECTED",
    "CAMERA_OFF": "CAMERA_INTERRUPTED",
    "MIC_MUTED": "MICROPHONE_INTERRUPTED",
}


class ProctoringService:
    """Handles policy normalization, event logging, appeals, review, and reproducible scoring."""

    @staticmethod
    def canonicalize_event_type(raw_type: str) -> str:
        norm = (raw_type or "UNKNOWN_SIGNAL").strip().upper().replace(" ", "_")
        return LEGACY_EVENT_ALIASES.get(norm, norm)

    @classmethod
    def classify_event(cls, event_type: str, confidence_score: float | None = None) -> tuple[str, str, str, float]:
        """Returns (canonical_type, category, canonical_severity, base_penalty)."""
        canonical = cls.canonicalize_event_type(event_type)
        if canonical in PROCTORING_EVENT_POLICY:
            category, severity, base_penalty = PROCTORING_EVENT_POLICY[canonical]
        else:
            category, severity, base_penalty = ("attention_signal", "low", 2.0)

        return canonical, category, severity, base_penalty

    @classmethod
    def compute_reproducible_integrity_score(cls, events: list[InterviewEvent]) -> float:
        """
        Deterministically computes interview integrity score [0.0, 100.0] from persisted events.
        - Dismissed and Appeal-Accepted events contribute 0.
        - Technical interruptions and informational events contribute 0.
        - Repeated occurrences of the same event_type within DEDUP_WINDOW_SECONDS contribute 0.
        """
        ordered = sorted(
            events,
            key=lambda e: (e.occurred_at or e.created_at or datetime.min),
        )
        score = 100.0
        last_penalized_at: dict[str, datetime] = {}

        for ev in ordered:
            status_val = (ev.processing_status or "RECORDED").upper()
            if status_val in {"DISMISSED", "APPEAL_ACCEPTED"}:
                continue

            if (ev.event_metadata or {}).get("deduplicated_window") is True:
                continue

            canonical, category, _sev, base_penalty = cls.classify_event(ev.event_type, ev.confidence_score)
            if category in {"technical_interruption", "informational"} or base_penalty <= 0:
                continue

            ev_time = ev.occurred_at or ev.created_at
            prev_time = last_penalized_at.get(canonical)
            if ev_time and prev_time and (ev_time - prev_time) < timedelta(seconds=DEDUP_WINDOW_SECONDS):
                continue

            if ev_time:
                last_penalized_at[canonical] = ev_time

            conf_weight = 1.0
            if ev.confidence_score is not None:
                conf_weight = max(0.5, min(1.0, float(ev.confidence_score)))

            score -= round(base_penalty * conf_weight, 2)

        return round(max(0.0, min(100.0, score)), 2)

    async def record_event(
        self,
        db: AsyncSession,
        interview: Interview,
        event_type: str,
        confidence_score: float | None = None,
        duration: float | None = None,
        description: str | None = None,
        metadata: dict[str, Any] | None = None,
        occurred_at: datetime | None = None,
    ) -> InterviewEvent:
        canonical, category, severity, _ = self.classify_event(event_type, confidence_score)

        # Fetch existing events to compute hash chain + reproducible score
        res = await db.execute(
            select(InterviewEvent)
            .where(InterviewEvent.interview_id == interview.id)
            .order_by(InterviewEvent.created_at.asc())
        )
        existing_events = list(res.scalars().all())
        previous_hash = (
            existing_events[-1].event_hash
            if existing_events and existing_events[-1].event_hash
            else "0" * 64
        )

        event_ts = occurred_at.replace(tzinfo=None) if occurred_at else datetime.utcnow()
        is_duplicate_window = any(
            self.canonicalize_event_type(e.event_type) == canonical
            and (e.occurred_at or e.created_at)
            and abs((event_ts - (e.occurred_at or e.created_at)).total_seconds()) < DEDUP_WINDOW_SECONDS
            for e in existing_events
        )

        hash_input = f"{previous_hash}:{interview.id}:{canonical}:{event_ts.isoformat()}:{severity}"
        current_hash = hashlib.sha256(hash_input.encode("utf-8")).hexdigest()

        signal = (
            "SUSPICIOUS"
            if severity == "high"
            else "WARNING"
            if severity == "medium"
            else "NORMAL"
        )

        enriched_meta = dict(metadata or {})
        enriched_meta["category"] = category
        enriched_meta["canonical_event_type"] = canonical
        enriched_meta["deduplicated_window"] = is_duplicate_window

        clamped_conf = None
        if confidence_score is not None:
            clamped_conf = round(max(0.0, min(1.0, float(confidence_score))), 3)

        event_obj = InterviewEvent(
            interview_id=interview.id,
            candidate_id=interview.candidate_id,
            event_type=canonical,
            severity=severity,
            confidence_score=clamped_conf,
            processing_status="RECORDED",
            duration=duration,
            description=description,
            event_metadata=enriched_meta,
            previous_hash=previous_hash,
            event_hash=current_hash,
            integrity_signal=signal,
            occurred_at=event_ts,
        )
        db.add(event_obj)
        await db.flush()

        interview.integrity_score = self.compute_reproducible_integrity_score(existing_events + [event_obj])
        await db.commit()
        await db.refresh(event_obj)
        return event_obj

    async def recompute_and_persist_score(self, db: AsyncSession, interview: Interview) -> float:
        res = await db.execute(
            select(InterviewEvent).where(InterviewEvent.interview_id == interview.id)
        )
        events = list(res.scalars().all())
        new_score = self.compute_reproducible_integrity_score(events)
        interview.integrity_score = new_score
        await db.commit()
        return new_score
