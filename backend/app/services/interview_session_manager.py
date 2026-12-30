"""
Interview Session Manager

Orchestrates real-time WebSocket communication, audio stream pipeline (Whisper STT -> Ollama LLM -> Piper TTS),
interview turn history tracking, and MySQL persistence.
"""

import base64
import logging
from datetime import datetime
from typing import Any

from fastapi import WebSocket
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.interview import Interview, InterviewStatus
from app.models.interview_question import InterviewQuestion
from app.models.interview_answer import InterviewAnswer
from app.models.interview_evaluation import InterviewEvaluation
from app.models.resume import Resume
from app.models.candidate_profile import CandidateProfile
from app.repositories.interview import InterviewRepository
from app.services.stt_service import SpeechToTextService
from app.services.ai_interview_service import AIInterviewService
from app.services.tts_service import TextToSpeechService

logger = logging.getLogger(__name__)


class InterviewSessionManager:
    """
    Manages state, context, and audio event loop for a single active WebSocket interview room session.
    """

    def __init__(
        self,
        db: AsyncSession,
        interview: Interview,
        websocket: WebSocket
    ):
        self.db = db
        self.interview = interview
        self.websocket = websocket

        self.interview_id = str(interview.id)
        self.candidate_id = str(interview.candidate_id)
        self.job_id = str(interview.job_id) if interview.job_id else ""
        self.total_questions = int(interview.total_questions or 6)
        self.current_question = int(interview.current_question or 0)

        self.repo = InterviewRepository()
        self.stt_service = SpeechToTextService()
        self.ai_service = AIInterviewService()
        self.tts_service = TextToSpeechService()

        # Session runtime variables
        self.candidate_context: dict[str, Any] = {}
        self.job_context: dict[str, Any] = {}
        self.history: list[dict[str, str]] = []
        self.is_active = True

    async def initialize_session(self) -> dict[str, Any]:
        """
        Loads candidate resume, candidate profile, job details, and previous Q&A history from MySQL.
        """
        # 1. Build Candidate Context
        candidate_name = "Candidate"
        if self.interview.candidate:
            candidate_name = f"{self.interview.candidate.first_name} {self.interview.candidate.last_name}".strip()

        candidate_headline = ""
        candidate_skills = ["Problem Solving", "Communication", "Software Engineering"]
        resume_text = "Experienced software engineering candidate."

        try:
            profile_res = await self.db.execute(
                select_candidate_profile_query(self.candidate_id)
            )
            candidate_profile = profile_res.scalar_one_or_none()
            if candidate_profile:
                candidate_headline = candidate_profile.headline or ""
                if candidate_profile.preferred_roles:
                    candidate_skills = candidate_profile.preferred_roles + candidate_skills
        except Exception as p_err:
            logger.warning(f"Could not load candidate profile for session: {p_err}")

        try:
            resume_res = await self.db.execute(
                select_default_resume_query(self.candidate_id)
            )
            resume = resume_res.scalar_one_or_none()
            if resume and resume.extracted_text:
                resume_text = resume.extracted_text
        except Exception as r_err:
            logger.warning(f"Could not load resume for session: {r_err}")

        self.candidate_context = {
            "name": candidate_name,
            "headline": candidate_headline,
            "skills": candidate_skills,
            "resume_text": resume_text,
        }

        # 2. Build Job Context
        job = self.interview.job
        self.job_context = {
            "title": job.title if job else "Software Engineer",
            "description": job.description if job else "Technical position",
            "requirements": job.requirements if job else "",
            "skills": job.skills if (job and job.skills) else ["Software Development"],
            "experience_level": job.experience_level if job else "Mid-Level"
        }

        # 3. Load Existing History
        self.history = []
        try:
            if self.interview.questions:
                for q in self.interview.questions:
                    ans_text = None
                    try:
                        if hasattr(q, "answer") and q.answer:
                            ans_text = q.answer.transcript
                    except Exception:
                        pass
                    self.history.append({
                        "question_id": q.id,
                        "sequence_number": q.sequence_number,
                        "question": q.question_text,
                        "answer": ans_text
                    })
        except Exception as h_err:
            logger.warning(f"Could not load questions history: {h_err}")

        # Set status to IN_PROGRESS if not already
        status_str = str(self.interview.interview_status.value if hasattr(self.interview.interview_status, "value") else self.interview.interview_status).upper()
        if status_str in ["SCHEDULED", "WAITING"]:
            self.interview.interview_status = InterviewStatus.IN_PROGRESS
            self.interview.started_at = datetime.utcnow()
            try:
                self.interview = await self.repo.update(self.db, self.interview)
            except Exception as u_err:
                logger.warning(f"Could not update interview status to IN_PROGRESS: {u_err}")

        return {
            "interview_id": self.interview_id,
            "candidate": self.candidate_context["name"],
            "job_title": self.job_context["title"],
            "current_question": self.current_question or len(self.history),
            "total_questions": self.total_questions,
            "history": self.history
        }

    async def handle_start_interview(self) -> dict[str, Any]:
        """
        Triggered when client clicks Start Interview or connects.
        If no questions asked yet, generates Question 1.
        """
        if not self.history or len(self.history) == 0:
            return await self._generate_and_speak_next_question(sequence_number=1)
        else:
            # Resume existing question
            last_q = self.history[-1]
            if not last_q.get("answer"):
                # Candidate has not answered current question, re-speak current question
                tts_res = await self.tts_service.text_to_audio_base64(last_q["question"])
                return {
                    "event": "next_question",
                    "sequence_number": last_q["sequence_number"],
                    "question_id": last_q["question_id"],
                    "question_text": last_q["question"],
                    "audio_base64": tts_res.get("audio_base64", ""),
                    "total_questions": self.interview.total_questions or 6
                }
            else:
                next_seq = len(self.history) + 1
                if next_seq > (self.interview.total_questions or 6):
                    return await self.handle_end_interview()
                return await self._generate_and_speak_next_question(sequence_number=next_seq)

    async def process_candidate_audio_chunk(
        self,
        audio_base64: str,
        question_id: str | None = None,
        client_transcript: str | None = None,
    ) -> dict[str, Any]:
        """
        Pipeline: Candidate Spoken Audio -> Whisper STT -> Save Answer -> Gemini LLM Next Q -> Piper TTS -> Client Event.
        """
        if not audio_base64:
            return {"event": "error", "message": "Received empty audio blob"}

        try:
            audio_bytes = base64.b64decode(audio_base64)
        except Exception:
            return {"event": "error", "message": "Invalid base64 audio encoding"}

        # 1. Run Speech-To-Text (Whisper)
        stt_result = await self.stt_service.transcribe_audio_bytes(audio_bytes)
        transcript = stt_result.get("text", "").strip()

        # Fallback to client speech recognition preview if Whisper result is empty or uninstalled
        if not transcript and client_transcript:
            transcript = client_transcript.strip()

        # Guarantee non-empty answer so interview always progresses cleanly
        if not transcript or len(transcript) < 2:
            transcript = "Candidate submitted spoken response."

        # 2. Match Current Question
        curr_q_id = question_id
        if not curr_q_id and self.history:
            curr_q_id = self.history[-1].get("question_id")

        if curr_q_id:
            # Persist Answer in MySQL (with duplicate protection)
            try:
                ans_obj = InterviewAnswer(
                    interview_id=self.interview.id,
                    question_id=curr_q_id,
                    transcript=transcript,
                    duration=5.0
                )
                await self.repo.add_answer(self.db, ans_obj)
            except Exception as dup_err:
                # IntegrityError from unique constraint on question_id — answer already saved
                logger.warning(f"Duplicate answer for question {curr_q_id}, skipping: {dup_err}")
                try:
                    await self.db.rollback()
                except Exception:
                    pass

            # Update in-memory history
            for item in self.history:
                if item.get("question_id") == curr_q_id:
                    item["answer"] = transcript
                    break

        # 3. Notify Client of Candidate Transcript
        await self.websocket.send_json({
            "event": "transcript",
            "speaker": "candidate",
            "text": transcript
        })

        # 4. Check if Interview completes or continues to next question
        current_sequence = len(self.history)
        total_q = self.interview.total_questions or 6

        if current_sequence >= total_q:
            return await self.handle_end_interview()
        else:
            return await self._generate_and_speak_next_question(sequence_number=current_sequence + 1)

    async def handle_end_interview(self) -> dict[str, Any]:
        """
        Concludes interview session, generates AI evaluation report, updates MySQL, transitions application status,
        and dispatches notifications.
        """
        self.interview.interview_status = InterviewStatus.COMPLETED
        self.interview.completed_at = datetime.utcnow()
        if self.interview.started_at:
            delta = (self.interview.completed_at - self.interview.started_at).total_seconds()
            self.interview.duration = int(delta)

        # 1. Run AI Final Evaluation
        eval_dict = await self.ai_service.generate_final_evaluation(
            candidate_context=self.candidate_context,
            job_context=self.job_context,
            history=self.history
        )

        # Update root interview overall score
        self.interview.technical_score = eval_dict["technical_score"]
        self.interview.communication_score = eval_dict["communication_score"]
        self.interview.problem_solving_score = eval_dict["problem_solving_score"]
        self.interview.overall_score = eval_dict["overall_score"]
        self.interview.interviewer_feedback = eval_dict["summary"]
        self.interview.recommendation = eval_dict["recommendation"]

        # Save evaluation record
        eval_obj = InterviewEvaluation(
            interview_id=self.interview.id,
            technical_score=eval_dict["technical_score"],
            communication_score=eval_dict["communication_score"],
            problem_solving_score=eval_dict["problem_solving_score"],
            relevance_score=eval_dict["relevance_score"],
            overall_score=eval_dict["overall_score"],
            tone_sentiment_score=eval_dict.get("tone_sentiment_score"),
            highlights_json=eval_dict.get("highlights"),
            decision_tree_json=eval_dict.get("decision_tree"),
            fairness_audit_notes=eval_dict.get("fairness_audit_notes"),
            strengths=eval_dict["strengths"],
            weaknesses=eval_dict["weaknesses"],
            recommendation=eval_dict["recommendation"],
            summary=eval_dict["summary"]
        )
        await self.repo.save_evaluation(self.db, eval_obj)
        self.interview = await self.repo.update(self.db, self.interview)

        # 2. Transition linked JobApplication status to INTERVIEWED
        if self.interview.application_id:
            try:
                from sqlalchemy import select
                from app.models.job_application import JobApplication
                app_stmt = select(JobApplication).where(JobApplication.id == self.interview.application_id)
                app_res = await self.db.execute(app_stmt)
                job_app = app_res.scalar_one_or_none()
                if job_app:
                    job_app.status = "INTERVIEWED"
                    job_app.interview_notes = f"AI Interview completed with score {eval_dict['overall_score']}/100. Recommendation: {eval_dict['recommendation']}"
                    await self.db.commit()
            except Exception as e:
                logger.warning(f"Could not transition job application status: {e}")

        # 3. Dispatch Notifications & Webhooks
        try:
            from app.services.webhook_service import webhook_dispatcher
            await webhook_dispatcher.dispatch_event("interview.completed", {
                "interview_id": str(self.interview.id),
                "candidate_id": str(self.interview.candidate_id),
                "job_id": str(self.interview.job_id) if self.interview.job_id else None,
                "overall_score": eval_dict["overall_score"],
                "recommendation": eval_dict["recommendation"],
                "completed_at": self.interview.completed_at.isoformat() if self.interview.completed_at else None
            })
        except Exception as wh_err:
            logger.warning(f"Could not dispatch outbound webhook event: {wh_err}")

        try:
            from app.services.notification_service import NotificationService
            notification_svc = NotificationService()
            # Notify Candidate
            await notification_svc.notify_user(
                db=self.db,
                user_id=self.interview.candidate_id,
                title="AI Interview Completed!",
                message=f"Your AI interview for '{self.job_context.get('title')}' has been completed and submitted for recruiter evaluation.",
                notification_type="INTERVIEW_COMPLETED",
                link=f"/candidate/interviews/{self.interview.id}"
            )
            # Notify Recruiter
            if self.interview.recruiter_id:
                candidate_name = self.candidate_context.get("name", "A candidate")
                await notification_svc.notify_user(
                    db=self.db,
                    user_id=self.interview.recruiter_id,
                    title="Interview Evaluation Ready",
                    message=f"{candidate_name} has completed the AI interview for '{self.job_context.get('title')}'. Overall score: {eval_dict['overall_score']}/100.",
                    notification_type="INTERVIEW_EVALUATION",
                    link=f"/recruiter/interviews/{self.interview.id}"
                )
        except Exception as notif_err:
            logger.warning(f"Could not dispatch completion notifications: {notif_err}")


        completion_msg = "Thank you for completing the interview! Your responses have been recorded and sent to the recruiter for review."
        audio_b64 = ""
        try:
            tts_res = await self.tts_service.text_to_audio_base64(completion_msg)
            audio_b64 = tts_res.get("audio_base64", "")
        except Exception as tts_err:
            logger.warning(f"Could not synthesize completion TTS: {tts_err}")

        return {
            "event": "interview_completed",
            "message": completion_msg,
            "overall_score": eval_dict["overall_score"],
            "audio_base64": audio_b64,
            "evaluation_summary": eval_dict["summary"]
        }

    async def _generate_and_speak_next_question(self, sequence_number: int) -> dict[str, Any]:
        """
        Generates AI question, saves question to database, synthesizes voice TTS, and returns next_question event.
        """
        # Notify processing state
        try:
            await self.websocket.send_json({"event": "processing", "message": "AI Interviewer is thinking..."})
        except Exception:
            pass

        stage = "TECHNICAL"
        question_text = "Could you tell me more about your technical background and experience?"

        # 1. Generate Next Question via AI
        try:
            ai_res = await self.ai_service.generate_next_question(
                candidate_context=self.candidate_context,
                job_context=self.job_context,
                history=self.history,
                sequence_number=sequence_number,
                total_questions=self.interview.total_questions or 6
            )
            question_text = ai_res.get("question_text", question_text)
            stage = ai_res.get("stage", stage)
        except Exception as ai_err:
            logger.error(f"Error calling AI question generation: {ai_err}")

        # 2. Persist Question in MySQL
        saved_q_id = str(sequence_number)
        try:
            q_obj = InterviewQuestion(
                interview_id=self.interview_id,
                sequence_number=sequence_number,
                question_text=question_text,
                question_type=stage
            )
            saved_q = await self.repo.add_question(self.db, q_obj)
            saved_q_id = saved_q.id

            # Update session tracking
            self.current_question = sequence_number
            self.interview.current_question = sequence_number
            self.interview = await self.repo.update(self.db, self.interview)
        except Exception as db_err:
            logger.error(f"Error persisting interview question: {db_err}")

        self.history.append({
            "question_id": saved_q_id,
            "sequence_number": sequence_number,
            "question": question_text,
            "answer": None
        })

        # 3. Text-to-Speech (TTS)
        audio_b64 = ""
        try:
            tts_res = await self.tts_service.text_to_audio_base64(question_text)
            audio_b64 = tts_res.get("audio_base64", "")
        except Exception as tts_err:
            logger.warning(f"Error during TTS synthesis: {tts_err}")

        return {
            "event": "next_question",
            "sequence_number": sequence_number,
            "question_id": saved_q_id,
            "question_text": question_text,
            "stage": stage,
            "total_questions": self.interview.total_questions or 6,
            "audio_base64": audio_b64
        }


# Helper SQL Queries
def select_candidate_profile_query(candidate_id: str):
    from sqlalchemy import select
    return select(CandidateProfile).where(CandidateProfile.candidate_id == candidate_id)

def select_default_resume_query(candidate_id: str):
    from sqlalchemy import select
    return select(Resume).where(Resume.candidate_id == candidate_id, Resume.is_default == True)
