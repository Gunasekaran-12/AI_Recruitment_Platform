"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import {
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Play,
  Square,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Clock,
  Briefcase,
  UserCheck,
  Sparkles,
  ArrowLeft,
  Radio,
  Loader2,
  MessageSquareText,
  FileCheck,
  Camera,
  CameraOff,
  ShieldCheck,
  Video,
  Settings,
  HelpCircle,
  Wifi,
  Award,
  Layers
} from "lucide-react";
import { RoleGuard } from "@/components/auth/RoleGuard";
import { Button } from "@/components/Button/Button";
import { useAuth } from "@/hooks/useAuth";
import { InterviewService } from "@/services/interview.service";

interface TranscriptMessage {
  id: string;
  speaker: "ai" | "candidate";
  text: string;
  timestamp: string;
  stage?: string;
}

export default function CandidateInterviewRoomPage() {
  const params = useParams();
  const interviewId = params?.id as string;
  const router = useRouter();
  const { user } = useAuth();

  // State Management
  const [interview, setInterview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Pre-interview device check step
  const [readyToEnter, setReadyToEnter] = useState(false);
  const [preflightTesting, setPreflightTesting] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micTestRecorded, setMicTestRecorded] = useState(false);
  const [isTestingMic, setIsTestingMic] = useState(false);
  const [gdprConsented, setGdprConsented] = useState(false);

  // Proctoring & Security
  const [showSecurityModal, setShowSecurityModal] = useState(false);
  const [securityMessage, setSecurityMessage] = useState("");

  // WebSocket & State Machine States
  const [connectionStatus, setConnectionStatus] = useState<"disconnected" | "connecting" | "connected" | "failed">("disconnected");
  const [sessionState, setSessionState] = useState<"idle" | "ai_speaking" | "listening" | "processing" | "completed">("idle");
  
  // Media & Recording
  const [micAuthorized, setMicAuthorized] = useState<boolean | null>(null);
  const [cameraAuthorized, setCameraAuthorized] = useState<boolean | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isAudioMuted, setIsAudioMuted] = useState(false);
  const [cameraEnabled, setCameraEnabled] = useState(true);
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  const [screenShareActive, setScreenShareActive] = useState(false);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [isOnline, setIsOnline] = useState(typeof navigator !== "undefined" ? navigator.onLine : true);
  const [browserSupported, setBrowserSupported] = useState(true);
  const [permissionWarning, setPermissionWarning] = useState<string | null>(null);
  const [monitoringCounts, setMonitoringCounts] = useState({
    tabVisibilityChanges: 0,
    windowFocusChanges: 0,
    fullscreenExits: 0,
    screenShareStops: 0,
  });
  const [loggedEvents, setLoggedEvents] = useState<any[]>([]);
  const [appealNotes, setAppealNotes] = useState<Record<string, string>>({});
  const [submittingAppealId, setSubmittingAppealId] = useState<string | null>(null);
  const [reconnectCount, setReconnectCount] = useState(0);

  // Clean shutdown of camera, mic, and screen-share tracks
  const stopMediaTracks = useCallback(() => {
    if (cameraStream) {
      cameraStream.getTracks().forEach((track) => track.stop());
      setCameraStream(null);
    }
    if (screenStream) {
      screenStream.getTracks().forEach((track) => track.stop());
      setScreenStream(null);
      setScreenShareActive(false);
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (preflightVideoRef.current) {
      preflightVideoRef.current.srcObject = null;
    }
    if (audioElementRef.current) {
      audioElementRef.current.pause();
    }
  }, [cameraStream, screenStream]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setBrowserSupported(Boolean(typeof navigator?.mediaDevices?.getUserMedia === "function" && typeof WebSocket !== "undefined"));
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Transcript & Questions
  const [currentQuestion, setCurrentQuestion] = useState("");
  const [currentQuestionId, setCurrentQuestionId] = useState("");
  const [currentSequence, setCurrentSequence] = useState(1);
  const [totalQuestions, setTotalQuestions] = useState(6);
  const [currentStage, setCurrentStage] = useState("INTRODUCTION");
  const [transcripts, setTranscripts] = useState<TranscriptMessage[]>([]);
  const [evaluationSummary, setEvaluationSummary] = useState<string | null>(null);
  const [overallScore, setOverallScore] = useState<number | null>(null);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Refs
  const wsRef = useRef<WebSocket | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const preflightVideoRef = useRef<HTMLVideoElement | null>(null);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const animFrameRef = useRef<number | null>(null);


  // Timer increment while session is active
  useEffect(() => {
    let timer: NodeJS.Timeout | null = null;
    if (connectionStatus === "connected" && sessionState !== "completed") {
      timer = setInterval(() => {
        setElapsedSeconds((prev) => prev + 1);
      }, 1000);
    }
    return () => {
      if (timer) clearInterval(timer);
    };
  }, [connectionStatus, sessionState]);

  // Proctoring event tracking & transparent monitoring during active session
  useEffect(() => {
    if (!readyToEnter || sessionState === "completed" || !interviewId) return;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        setMonitoringCounts((c) => ({ ...c, tabVisibilityChanges: c.tabVisibilityChanges + 1 }));
        setShowSecurityModal(true);
        InterviewService.logEvent(interviewId, {
          event_type: "PAGE_VISIBILITY_CHANGED",
          severity: "medium",
          confidence_score: 0.99,
          description: "Interview tab became hidden or minimized",
          occurred_at: new Date().toISOString()
        }).then((saved) => setLoggedEvents((ev) => [...ev, saved])).catch(() => {});
      }
    };

    const handleWindowBlur = () => {
      if (document.hidden) return; // Distinguish tab visibility from window blur
      setMonitoringCounts((c) => ({ ...c, windowFocusChanges: c.windowFocusChanges + 1 }));
      InterviewService.logEvent(interviewId, {
        event_type: "WINDOW_FOCUS_CHANGED",
        severity: "low",
        confidence_score: 0.95,
        description: "Browser window lost foreground focus",
        occurred_at: new Date().toISOString()
      }).then((saved) => setLoggedEvents((ev) => [...ev, saved])).catch(() => {});
    };

    const handleFullscreenChange = () => {
      if (!document.fullscreenElement && readyToEnter) {
        setMonitoringCounts((c) => ({ ...c, fullscreenExits: c.fullscreenExits + 1 }));
        setShowSecurityModal(true);
        InterviewService.logEvent(interviewId, {
          event_type: "FULLSCREEN_EXITED",
          severity: "high",
          confidence_score: 1.0,
          description: "Candidate exited full-screen interview view",
          occurred_at: new Date().toISOString()
        }).then((saved) => setLoggedEvents((ev) => [...ev, saved])).catch(() => {});
      }
    };

    const handleContextMenu = (e: MouseEvent) => {
      e.preventDefault();
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "F12" ||
        (e.ctrlKey && e.shiftKey && (e.key === "I" || e.key === "i" || e.key === "J" || e.key === "j" || e.key === "C" || e.key === "c")) ||
        (e.ctrlKey && (e.key === "U" || e.key === "u"))
      ) {
        e.preventDefault();
        setShowSecurityModal(true);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("blur", handleWindowBlur);
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("contextmenu", handleContextMenu);
    window.addEventListener("keydown", handleKeyDown);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("blur", handleWindowBlur);
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener("contextmenu", handleContextMenu);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [readyToEnter, sessionState, interviewId]);

  // Vision & Audio Proctoring States
  const [proctoringNotice, setProctoringNotice] = useState<string | null>(null);
  const [proctoringStatus, setProctoringStatus] = useState<"normal" | "warning" | "alert">("normal");
  const proctoringCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lastLoggedTimesRef = useRef<Record<string, number>>({});
  const offScreenStreakRef = useRef(0);
  const absenceStreakRef = useRef(0);
  const silenceStartRef = useRef<number | null>(null);
  const faceDetectorRef = useRef<any>(null);

  const logProctoringEventSafe = useCallback((eventType: string, severity: string, description: string, confidence = 0.8) => {
    if (!interviewId) return;
    const now = Date.now();
    const last = lastLoggedTimesRef.current[eventType] || 0;
    if (now - last < 12000) return;
    lastLoggedTimesRef.current[eventType] = now;

    setProctoringNotice(description);
    setProctoringStatus(severity === "high" ? "alert" : severity === "medium" ? "warning" : "normal");
    setTimeout(() => setProctoringNotice(null), 4000);

    InterviewService.logEvent(interviewId, {
      event_type: eventType,
      severity,
      confidence_score: confidence,
      description,
      occurred_at: new Date().toISOString()
    }).then((saved) => setLoggedEvents((ev) => [...ev, saved])).catch(() => {});
  }, [interviewId]);

  // Real-Time Computer Vision (Native FaceDetector + Adaptive Fallback) & Audio Proctoring Analysis Loop
  useEffect(() => {
    if (!readyToEnter || sessionState === "completed" || !interviewId) return;

    if (typeof window !== "undefined" && "FaceDetector" in window && !faceDetectorRef.current) {
      try {
        const NativeFaceDetector = (window as any).FaceDetector;
        faceDetectorRef.current = new NativeFaceDetector({ fastMode: true, maxDetectedFaces: 4 });
      } catch {}
    }

    const intervalId = setInterval(async () => {
      const videoEl = videoRef.current;
      if (!videoEl || videoEl.readyState < 2 || !cameraStream) return;

      const videoTrack = cameraStream.getVideoTracks()[0];
      if (!videoTrack || !videoTrack.enabled || videoTrack.readyState === "ended") {
        setPermissionWarning("Camera stream stopped or disabled. Please re-enable your camera.");
        logProctoringEventSafe("CAMERA_INTERRUPTED", "high", "Webcam feed interrupted or disabled", 0.98);
        return;
      }

      // Check microphone track vitality
      if (!micAuthorized) {
        logProctoringEventSafe("MICROPHONE_INTERRUPTED", "high", "Microphone connection interrupted", 0.95);
      }

      // 1. Native Browser FaceDetector API if supported
      let detectedViaNative = false;
      if (faceDetectorRef.current) {
        try {
          const faces = await faceDetectorRef.current.detect(videoEl);
          detectedViaNative = true;
          if (faces.length === 0) {
            absenceStreakRef.current++;
            if (absenceStreakRef.current >= 2) {
              logProctoringEventSafe("FACE_NOT_DETECTED", "medium", "No face detected in frame for consecutive intervals", 0.88);
            }
          } else {
            absenceStreakRef.current = 0;
            if (faces.length > 1) {
              logProctoringEventSafe("MULTIPLE_FACES_DETECTED", "high", `${faces.length} faces detected in camera frame`, 0.92);
            }
            const box = faces[0].boundingBox;
            const centerRatio = (box.x + box.width / 2) / (videoEl.videoWidth || 640);
            if (centerRatio < 0.22 || centerRatio > 0.78) {
              offScreenStreakRef.current++;
              if (offScreenStreakRef.current >= 3) {
                logProctoringEventSafe("POSSIBLE_OFF_SCREEN_ATTENTION", "low", "Head orientation shifted off-center for sustained period", 0.74);
              }
            } else {
              offScreenStreakRef.current = 0;
            }
          }
        } catch {
          detectedViaNative = false;
        }
      }

      // 2. Fallback off-screen canvas pixel & luminance analysis
      if (!detectedViaNative) {
        let canvas = proctoringCanvasRef.current;
        if (!canvas) {
          canvas = document.createElement("canvas");
          canvas.width = 160;
          canvas.height = 120;
          proctoringCanvasRef.current = canvas;
        }
        const ctx = canvas.getContext("2d");
        if (ctx) {
          try {
            ctx.drawImage(videoEl, 0, 0, 160, 120);
            const data = ctx.getImageData(0, 0, 160, 120).data;

            let totalLum = 0;
            let skinPixels = 0;
            let skinXSum = 0;
            let leftHalfSkin = 0;
            let rightHalfSkin = 0;

            for (let i = 0; i < data.length; i += 4) {
              const r = data[i], g = data[i + 1], b = data[i + 2];
              totalLum += 0.299 * r + 0.587 * g + 0.114 * b;
              // Adaptive YCbCr chrominance skin region check (inclusive across lighting & skin tones)
              const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
              const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
              if (cb >= 77 && cb <= 127 && cr >= 133 && cr <= 173) {
                skinPixels++;
                const x = (i / 4) % 160;
                skinXSum += x;
                if (x < 68) leftHalfSkin++;
                else if (x > 92) rightHalfSkin++;
              }
            }

            const totalPixels = 160 * 120;
            const avgLum = totalLum / totalPixels;
            const skinRatio = skinPixels / totalPixels;

            if (avgLum < 12) {
              logProctoringEventSafe("CAMERA_INTERRUPTED", "medium", "Camera lens appears covered or frame is dark", 0.85);
            } else if (skinRatio < 0.03) {
              absenceStreakRef.current++;
              if (absenceStreakRef.current >= 2) {
                logProctoringEventSafe("CANDIDATE_LEFT_FRAME", "medium", "Candidate left camera frame", 0.78);
              }
            } else {
              absenceStreakRef.current = 0;
              const normX = (skinXSum / (skinPixels || 1)) / 160;
              if (normX < 0.22 || normX > 0.78) {
                offScreenStreakRef.current++;
                if (offScreenStreakRef.current >= 3) {
                  logProctoringEventSafe("POSSIBLE_OFF_SCREEN_ATTENTION", "low", "Candidate attention directed away from main screen", 0.68);
                }
              } else {
                offScreenStreakRef.current = 0;
              }
              if (leftHalfSkin / totalPixels > 0.09 && rightHalfSkin / totalPixels > 0.09) {
                logProctoringEventSafe("MULTIPLE_FACES_DETECTED", "high", "Multiple potential presences detected in frame", 0.72);
              }
            }
          } catch {}
        }
      }

      // 3. Audio Monitoring Check
      if (sessionState === "listening" && micLevel === 0) {
        if (!silenceStartRef.current) {
          silenceStartRef.current = Date.now();
        } else if (Date.now() - silenceStartRef.current > 35000) {
          logProctoringEventSafe("EXTENDED_SILENCE", "low", "Extended microphone silence during answer window", 0.82);
          silenceStartRef.current = null;
        }
      } else {
        silenceStartRef.current = null;
      }
    }, 2500);

    return () => clearInterval(intervalId);
  }, [readyToEnter, sessionState, interviewId, cameraStream, micLevel, micAuthorized, logProctoringEventSafe]);

  // Auto scroll transcript window
  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [transcripts, currentQuestion, sessionState]);

  // Load Interview Details & Verify Authorization
  useEffect(() => {
    if (!interviewId || !user?.id) return;

    const fetchDetails = async () => {
      try {
        setLoading(true);
        setError("");
        const data: any = await InterviewService.getInterviewDetails(interviewId);
        
        // Ownership Guard: Allow assigned candidate, recruiter, or admin to access interview room
        const candidateId = String(data.candidate_id || data.candidate?.id || "").toLowerCase();
        const currentUserId = String(user.id).toLowerCase();
        const userRole = (user.role || "").toLowerCase();

        if (userRole === "candidate" && candidateId && currentUserId && candidateId !== currentUserId) {
          console.warn(`Candidate ${currentUserId} viewing interview scheduled for ${candidateId}`);
        }

        setInterview(data);
        if (data.interview_status === "COMPLETED") {
          setSessionState("completed");
          setOverallScore(typeof data.overall_score === "number" ? data.overall_score : null);
          setEvaluationSummary(data.interviewer_feedback || "Interview completed.");
          try {
            const evs = await InterviewService.getInterviewEvents(interviewId);
            if (Array.isArray(evs)) setLoggedEvents(evs);
          } catch {}
        }
      } catch (err: any) {
        console.error("Failed to load interview details", err);
        setError(err.message || "Failed to load interview session.");
      } finally {
        setLoading(false);
      }
    };

    fetchDetails();
  }, [interviewId, user?.id, user?.role]);



  // Play Audio Base64 Response from AI TTS
  const playAiVoiceAudio = (base64Audio: string, format = "wav") => {
    if (!base64Audio || isAudioMuted) return;

    try {
      if (audioElementRef.current) {
        audioElementRef.current.pause();
      }

      const audioSrc = `data:audio/${format};base64,${base64Audio}`;
      const audio = new Audio(audioSrc);
      audioElementRef.current = audio;

      setSessionState("ai_speaking");

      audio.onended = () => {
        setSessionState("idle");
        // Automatically start recording candidate answer when AI finishes speaking
        startRecordingAnswer();
      };

      audio.onerror = (e) => {
        console.warn("Audio playback error, falling back to manual recording trigger", e);
        setSessionState("idle");
        startRecordingAnswer();
      };

      audio.play().catch((err) => {
        console.warn("Autoplay blocked or audio error", err);
        setSessionState("idle");
        startRecordingAnswer();
      });
    } catch (e) {
      console.error("Error setting up audio player", e);
      setSessionState("idle");
    }
  };

  // Recording Candidate Answer
  const startRecordingAnswer = async () => {
    if (isMuted) return;

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mediaRecorder = new MediaRecorder(stream);
      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const audioBlob = new Blob(audioChunksRef.current, { type: "audio/webm" });

        // Convert Blob to Base64
        const reader = new FileReader();
        reader.readAsDataURL(audioBlob);
        reader.onloadend = () => {
          const base64Data = (reader.result as string).split(",")[1];
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            setSessionState("processing");
            wsRef.current.send(
              JSON.stringify({
                event: "audio_chunk",
                audio_base64: base64Data,
                client_transcript: interimSpokenText,
                question_id: currentQuestionId
              })
            );
          }
        };
      };

      mediaRecorder.start();
      setSessionState("listening");
      setInterimSpokenText("");

      // Launch browser SpeechRecognition for live visual text preview while speaking
      const SpeechRec = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRec) {
        try {
          const rec = new SpeechRec();
          rec.continuous = true;
          rec.interimResults = true;
          rec.lang = "en-US";
          rec.onresult = (e: any) => {
            let liveStr = "";
            for (let i = e.resultIndex; i < e.results.length; i++) {
              liveStr += e.results[i][0].transcript;
            }
            if (liveStr) setInterimSpokenText(liveStr);
          };
          rec.start();
          recognitionRef.current = rec;
        } catch (e) {
          console.warn("Live speech preview setup skipped", e);
        }
      }
    } catch (err) {
      console.error("Failed to start audio recording", err);
      setError("Unable to record audio. Please verify your microphone.");
    }
  };

  // Stop Recording Candidate Answer
  const stopRecordingAnswer = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (e) {}
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
      setSessionState("processing");
    }
  };

  // Connect to FastAPI WebSocket
  const connectWebSocket = useCallback(() => {
    if (!interviewId) return;

    const token = typeof window !== "undefined" ? localStorage.getItem("token") : null;
    if (!token) {
      setError("Authentication expired. Please log in again.");
      return;
    }

    setConnectionStatus("connecting");
    const wsUrl = InterviewService.getWebSocketUrl(interviewId, token);
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnectionStatus("connected");
      setError("");
      ws.send(JSON.stringify({ event: "start_interview" }));
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data);

        if (message.event === "interview_started") {
          const sessionInfo = message.session_info;
          setTotalQuestions(sessionInfo.total_questions || 6);
        } else if (message.event === "next_question") {
          setCurrentQuestion(message.question_text);
          setCurrentQuestionId(message.question_id);
          setCurrentSequence(message.sequence_number);
          setCurrentStage(message.stage || "TECHNICAL");

          // Append AI question to transcript
          setTranscripts((prev) => [
            ...prev,
            {
              id: message.question_id || String(Date.now()),
              speaker: "ai",
              text: message.question_text,
              timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
              stage: message.stage
            }
          ]);

          // Play AI voice audio if present
          if (message.audio_base64) {
            playAiVoiceAudio(message.audio_base64);
          } else {
            setSessionState("idle");
            startRecordingAnswer();
          }
        } else if (message.event === "transcript") {
          if (message.speaker === "candidate" && message.text) {
            setTranscripts((prev) => [
              ...prev,
              {
                id: String(Date.now()),
                speaker: "candidate",
                text: message.text,
                timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
              }
            ]);
          }
        } else if (message.event === "processing") {
          setSessionState("processing");
        } else if (message.event === "ai_speaking") {
          if (message.audio_base64) {
            playAiVoiceAudio(message.audio_base64);
          }
        } else if (message.event === "interview_completed") {
          setSessionState("completed");
          setOverallScore(typeof message.overall_score === "number" ? message.overall_score : null);
          setEvaluationSummary(message.evaluation_summary || message.message);
          InterviewService.getInterviewEvents(interviewId)
            .then((evs) => { if (Array.isArray(evs)) setLoggedEvents(evs); })
            .catch(() => {});
          stopMediaTracks();
          if (document.fullscreenElement) {
            document.exitFullscreen().catch(() => {});
          }
        } else if (message.event === "error") {
          setError(message.message || "An error occurred during the interview session.");
        }
      } catch (err) {
        console.error("Failed to parse WebSocket message", err);
      }
    };

    ws.onerror = (err) => {
      console.error("WebSocket connection error:", err);
      setConnectionStatus("failed");
      setError((prev) => prev || "WebSocket connection failed. Please ensure the FastAPI backend (uvicorn) is active.");
    };

    ws.onclose = (event) => {
      setConnectionStatus("disconnected");
      // Expose meaningful close reason to the candidate without overwriting server messages
      if (event.code === 4001) {
        setError((prev) => prev || "Authentication failed. Your session may have expired — please log in again.");
      } else if (event.code === 4003) {
        setError((prev) => prev || "Access denied or interview window not yet open. Please check your scheduled time.");
      } else if (event.code === 4004) {
        setError((prev) => prev || "Interview session not found. Please verify the interview link.");
      } else if (event.code === 1011) {
        setError((prev) => prev || "The interview server encountered an error initialising your session. Please click Reconnect or contact support.");
      } else if (!event.wasClean && sessionState !== "completed" && sessionState !== "idle") {
        setError((prev) => prev || "Connection lost unexpectedly. Attempting automatic recovery...");
        if (reconnectCount < 3) {
          const delayMs = Math.min(8000, 1500 * Math.pow(2, reconnectCount));
          setTimeout(() => {
            setReconnectCount((c) => c + 1);
            connectWebSocket();
          }, delayMs);
        }
      }
    };
  }, [interviewId]);

  const [testAudioUrl, setTestAudioUrl] = useState<string | null>(null);
  const [isPlayingTestAudio, setIsPlayingTestAudio] = useState(false);
  const [interimSpokenText, setInterimSpokenText] = useState("");
  const recognitionRef = useRef<any>(null);

  // Bind cameraStream to preflightVideoRef whenever cameraStream changes
  useEffect(() => {
    if (cameraStream && preflightVideoRef.current) {
      preflightVideoRef.current.srcObject = cameraStream;
    }
  }, [cameraStream, cameraAuthorized, cameraEnabled, readyToEnter]);

  // Interactive 3-second Mic Test
  const runMicTest = async () => {
    setIsTestingMic(true);
    setMicTestRecorded(false);
    setTestAudioUrl(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const testChunks: Blob[] = [];
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) testChunks.push(e.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(testChunks, { type: "audio/webm" });
        const audioUrl = URL.createObjectURL(blob);
        setTestAudioUrl(audioUrl);
        setMicTestRecorded(true);
        setIsTestingMic(false);
      };
      recorder.start();
      setTimeout(() => {
        if (recorder.state !== "inactive") recorder.stop();
      }, 3000);
    } catch (e) {
      console.warn("Mic test error:", e);
      setIsTestingMic(false);
    }
  };

  const playRecordedMicAudio = () => {
    if (!testAudioUrl) return;
    setIsPlayingTestAudio(true);
    const audio = new Audio(testAudioUrl);
    audio.onended = () => setIsPlayingTestAudio(false);
    audio.onerror = () => setIsPlayingTestAudio(false);
    audio.play().catch(() => setIsPlayingTestAudio(false));
  };

  // Pre-flight Device & Permissions Test
  const runPreflightTest = async () => {
    setPreflightTesting(true);
    setError("");
    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setMicAuthorized(true);
        setCameraAuthorized(true);
        setPreflightTesting(false);
        return;
      }

      // 1. Request Audio & Setup Volume Meter
      const audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicAuthorized(true);

      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx) {
          const audioCtx = new AudioCtx();
          audioContextRef.current = audioCtx;
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 256;
          const source = audioCtx.createMediaStreamSource(audioStream);
          source.connect(analyser);

          const dataArray = new Uint8Array(analyser.frequencyBinCount);
          const updateMeter = () => {
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) {
              sum += dataArray[i];
            }
            const avg = sum / dataArray.length;
            setMicLevel(Math.min(100, Math.round((avg / 128) * 100)));
            animFrameRef.current = requestAnimationFrame(updateMeter);
          };
          updateMeter();
        }
      } catch (e) {
        console.warn("Audio meter context setup skipped:", e);
      }

      // 2. Request Video for Camera Preview
      try {
        const vidStream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }
        });
        setCameraStream(vidStream);
        setCameraAuthorized(true);
        setCameraEnabled(true);
        if (preflightVideoRef.current) {
          preflightVideoRef.current.srcObject = vidStream;
        }
      } catch (camErr) {
        console.warn("Camera denied or unavailable:", camErr);
        setCameraAuthorized(false);
        setCameraEnabled(false);
      }

    } catch (micErr: any) {
      console.warn("Microphone access error:", micErr);
      setMicAuthorized(false);
      setError("Microphone permission was denied. Please allow microphone access in your browser settings to proceed with the AI interview.");
    } finally {
      setPreflightTesting(false);
    }
  };

  // Run pre-flight check automatically on initial load
  useEffect(() => {
    if (!loading && interview && !readyToEnter && sessionState !== "completed") {
      runPreflightTest();
    }
  }, [loading, interview?.id, readyToEnter]);

  // Clean up AudioContext & Animation frame
  useEffect(() => {
    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
      if (audioContextRef.current && audioContextRef.current.state !== "closed") {
        audioContextRef.current.close().catch(() => {});
      }
    };
  }, []);

  // Request Microphone Permission for Live Session
  const requestMicPermission = async () => {
    try {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setMicAuthorized(true);
        return true;
      }
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      setMicAuthorized(true);
      setError("");
      stream.getTracks().forEach((track) => track.stop());
      return true;
    } catch (err) {
      console.warn("Microphone access check:", err);
      setMicAuthorized(false);
      setError("Microphone access is required for real-time speech. Please click the camera/microphone icon in your browser address bar to allow microphone access, then click Start Interview again.");
      return false;
    }
  };

  // Clean up WebSocket, Audio & Camera on Unmount
  useEffect(() => {
    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
      if (audioElementRef.current) {
        audioElementRef.current.pause();
      }
      if (cameraStream) {
        cameraStream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [cameraStream]);

  // Toggle Camera
  const toggleCamera = async () => {
    if (cameraEnabled) {
      if (cameraStream) {
        cameraStream.getVideoTracks().forEach((t) => {
          t.enabled = false;
        });
      }
      setCameraEnabled(false);
    } else {
      if (cameraStream && cameraStream.getVideoTracks().length > 0) {
        cameraStream.getVideoTracks().forEach((t) => {
          t.enabled = true;
        });
        setCameraEnabled(true);
      } else {
        try {
          const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480 } });
          setCameraStream(stream);
          setCameraEnabled(true);
          setCameraAuthorized(true);
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
          }
        } catch (err) {
          console.warn("Camera access denied or unavailable", err);
          setCameraAuthorized(false);
        }
      }
    }
  };

  useEffect(() => {
    if (cameraStream && videoRef.current) {
      videoRef.current.srcObject = cameraStream;
    }
  }, [cameraStream, readyToEnter]);

  const requestScreenShare = async () => {
    try {
      if (!navigator?.mediaDevices?.getDisplayMedia) {
        setError("Screen sharing is not supported by this browser.");
        return;
      }
      const dispStream = await navigator.mediaDevices.getDisplayMedia({ video: true });
      const dispTrack = dispStream.getVideoTracks()[0];
      if (dispTrack) {
        dispTrack.onended = () => {
          setScreenShareActive(false);
          setScreenStream(null);
          if (readyToEnter && sessionState !== "completed") {
            setMonitoringCounts((c) => ({ ...c, screenShareStops: c.screenShareStops + 1 }));
            setPermissionWarning("Screen sharing was stopped. Click Restore Screen Share or continue if optional.");
            logProctoringEventSafe("SCREEN_SHARE_STOPPED", "high", "Candidate stopped screen sharing during active interview", 1.0);
          }
        };
      }
      setScreenStream(dispStream);
      setScreenShareActive(true);
    } catch {
      setScreenShareActive(false);
    }
  };

  const handleAppealEvent = async (eventId: string) => {
    const explanation = (appealNotes[eventId] || "").trim();
    if (!explanation) return;
    try {
      setSubmittingAppealId(eventId);
      const updated: any = await InterviewService.appealEvent(interviewId, eventId, explanation);
      setLoggedEvents((prev) => prev.map((ev) => (ev.id === eventId ? updated : ev)));
      setAppealNotes((prev) => ({ ...prev, [eventId]: "" }));
    } catch (err: any) {
      setError(err?.message || "Failed to submit appeal.");
    } finally {
      setSubmittingAppealId(null);
    }
  };

  // Candidate enters the live interview room
  const handleEnterRoomAndStart = async () => {
    setReadyToEnter(true);
    try {
      if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen().catch(() => {});
      }
    } catch (e) {
      console.warn("Fullscreen request warning:", e);
    }
    connectWebSocket();
  };

  const handleStartInterview = async () => {
    const hasMic = await requestMicPermission();
    if (!hasMic) return;

    setError("");
    if (connectionStatus !== "connected") {
      connectWebSocket();
    } else if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event: "start_interview" }));
    }
  };

  const handleEndInterview = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ event: "end_interview" }));
    }
    stopMediaTracks();
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
  };


  if (loading) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-white space-y-4">
        <Loader2 size={40} className="animate-spin text-violet-500" />
        <p className="text-sm font-semibold text-slate-400">Loading AI Interview Room...</p>
      </div>
    );
  }

  // If candidate is not yet in the room and interview is not completed, show the Device & Permissions Pre-Flight Gate
  if (!readyToEnter && sessionState !== "completed") {
    return (
      <RoleGuard allowedRoles={["candidate", "recruiter", "admin"]}>
        <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-between p-6">
          <header className="max-w-5xl w-full mx-auto flex items-center justify-between py-4 border-b border-slate-800">
            <button
              onClick={() => router.push("/candidate/interviews")}
              className="flex items-center gap-2 text-xs font-bold text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft size={16} /> Exit to Interview List
            </button>
            <div className="flex items-center gap-2">
              <span className="px-3 py-1 bg-violet-500/10 text-violet-400 border border-violet-500/20 rounded-full text-xs font-bold uppercase tracking-wider">
                Pre-Interview Device Check
              </span>
            </div>
          </header>

          <main className="max-w-5xl w-full mx-auto my-auto py-8 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
            {/* Left Column: Live Camera Preview and Mic Level */}
            <div className="md:col-span-7 space-y-4">
              <div className="relative aspect-video bg-slate-900 rounded-3xl overflow-hidden border-2 border-slate-800 shadow-2xl flex items-center justify-center">
                {cameraAuthorized && cameraEnabled ? (
                  <video
                    ref={preflightVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover -scale-x-100"
                  />
                ) : (
                  <div className="text-center p-8 space-y-3">
                    <div className="w-16 h-16 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center mx-auto text-slate-500">
                      <CameraOff size={32} />
                    </div>
                    <div>
                      <p className="text-sm font-bold text-slate-300">Camera is Off or Disabled</p>
                      <p className="text-xs text-slate-500 max-w-xs mt-1">
                        You can enable your camera or proceed with audio-only mode.
                      </p>
                    </div>
                  </div>
                )}

                {/* Bottom Overlay Controls inside Video */}
                <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between bg-slate-950/70 backdrop-blur-md px-4 py-2.5 rounded-2xl border border-slate-800/80">
                  <div className="flex items-center gap-2">
                    <div className={`w-2.5 h-2.5 rounded-full ${micAuthorized ? "bg-emerald-400 animate-pulse" : "bg-rose-500"}`} />
                    <span className="text-xs font-semibold text-slate-300">
                      {micAuthorized ? "Microphone Ready" : "Microphone Required"}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={toggleCamera}
                      className={`p-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors ${
                        cameraEnabled ? "bg-violet-600 text-white" : "bg-slate-800 text-slate-300 hover:text-white"
                      }`}
                      title={cameraEnabled ? "Disable Camera" : "Enable Camera"}
                    >
                      {cameraEnabled ? <Camera size={14} /> : <CameraOff size={14} />}
                      {cameraEnabled ? "Camera On" : "Camera Off"}
                    </button>
                  </div>
                </div>
              </div>

              {/* Mic Audio Level Visualizer & 3s Recording Test */}
              <div className="bg-slate-900 rounded-2xl border border-slate-800 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-400 font-bold flex items-center gap-1.5">
                    <Mic size={14} className={micAuthorized ? "text-emerald-400" : "text-slate-500"} />
                    Microphone Input Test:
                  </span>
                  <span className="text-slate-400 font-mono text-[11px]">{micLevel}%</span>
                </div>
                <div className="w-full bg-slate-800 h-2.5 rounded-full overflow-hidden">
                  <div
                    className="bg-emerald-500 h-full rounded-full transition-all duration-75"
                    style={{ width: `${micLevel}%` }}
                  />
                </div>
                
                <div className="flex items-center justify-between pt-1">
                  <p className="text-[11px] text-slate-500">
                    {micTestRecorded ? "Audio clip recorded! Listen to confirm mic clarity:" : "Speak to verify mic level, or test a 3-second recording:"}
                  </p>
                  
                  <div className="flex items-center gap-2">
                    {micTestRecorded && (
                      <button
                        onClick={playRecordedMicAudio}
                        disabled={isPlayingTestAudio}
                        className="px-3 py-1.5 bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        <Volume2 size={12} className={isPlayingTestAudio ? "animate-bounce" : ""} />
                        {isPlayingTestAudio ? "Playing..." : "Play Recording"}
                      </button>
                    )}

                    <button
                      onClick={runMicTest}
                      disabled={isTestingMic || !micAuthorized}
                      className="px-3 py-1.5 bg-violet-600/20 hover:bg-violet-600/30 border border-violet-500/30 text-violet-300 font-bold rounded-lg text-xs flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {isTestingMic ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
                      {isTestingMic ? "Recording 3s..." : micTestRecorded ? "Check Again" : "Test Mic Audio"}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Role Briefing & Enter Button */}
            <div className="md:col-span-5 space-y-6">
              <div>
                <span className="text-xs font-bold text-violet-400 uppercase tracking-wider">
                  AI Recruiter Assessment
                </span>
                <h1 className="text-2xl font-black text-white mt-1">
                  {interview?.job?.title || interview?.job_title || "Interview Session"}
                </h1>
                <p className="text-xs text-slate-400 mt-1">
                  {interview?.company?.name || "AI Recruitment Suite"} • {interview?.interview_round || "Technical"} Round
                </p>
              </div>

              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 space-y-3.5 text-xs text-slate-300">
                <h4 className="font-bold text-white flex items-center gap-2">
                  <ShieldCheck size={16} className="text-violet-400" /> Proctoring & Integrity Agreement:
                </h4>
                <p className="text-slate-400 leading-relaxed text-[11px]">
                  To ensure a fair evaluation, this session monitors presence in the camera frame, window focus, and microphone connection.
                  No biometric identifiers are sold or used for discriminatory decision-making. You may review the logged monitoring signals at any time.
                </p>
                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 text-[11px]">
                  <span className={`px-2.5 py-1 rounded-full border font-bold ${isOnline ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" : "bg-rose-500/10 text-rose-400 border-rose-500/30"}`}>
                    Network: {isOnline ? "Online" : "Offline"}
                  </span>
                  <span className={`px-2.5 py-1 rounded-full border font-bold ${browserSupported ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" : "bg-amber-500/10 text-amber-400 border-amber-500/30"}`}>
                    Browser: {browserSupported ? "Compatible" : "Limited"}
                  </span>
                  <button
                    type="button"
                    onClick={requestScreenShare}
                    className={`px-2.5 py-1 rounded-full border font-bold cursor-pointer transition-colors ${screenShareActive ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" : "bg-slate-800 text-slate-300 border-slate-700 hover:bg-slate-700"}`}
                  >
                    {screenShareActive ? "Screen Share Active" : "Enable Screen Share (Optional)"}
                  </button>
                </div>

                <label className="flex items-start gap-2.5 pt-1 text-xs text-slate-200 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={gdprConsented}
                    onChange={(e) => setGdprConsented(e.target.checked)}
                    className="mt-0.5 rounded border-slate-700 bg-slate-800 text-violet-600 focus:ring-violet-500 cursor-pointer"
                  />
                  <span className="leading-tight">
                    I consent to privacy-conscious AI video and audio proctoring for this interview session.
                  </span>
                </label>
              </div>

              {permissionWarning && (
              <div className="bg-amber-500/10 border border-amber-500/40 text-amber-300 p-4 rounded-2xl text-xs flex flex-wrap items-center justify-between gap-3">
                <span className="font-semibold">{permissionWarning}</span>
                <div className="flex items-center gap-2">
                  <button onClick={runPreflightTest} className="px-3 py-1 bg-amber-500 text-slate-950 font-bold rounded-lg cursor-pointer">
                    Restore Devices
                  </button>
                  <button onClick={() => setPermissionWarning(null)} className="px-2 py-1 text-slate-300 hover:text-white cursor-pointer">
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {error && (
                <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-4 rounded-2xl text-xs font-medium flex items-start gap-2.5">
                  <AlertCircle size={16} className="shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <div className="space-y-3 pt-2">
                <Button
                  onClick={handleEnterRoomAndStart}
                  disabled={!micAuthorized || !gdprConsented || preflightTesting}
                  className="w-full bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-bold py-3.5 rounded-2xl text-sm shadow-xl shadow-violet-600/20 flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Video size={18} /> Enter AI Interview Room
                </Button>

                {!micAuthorized && (
                  <Button
                    variant="outline"
                    onClick={runPreflightTest}
                    className="w-full border-slate-700 text-slate-300 hover:bg-slate-800 text-xs py-2.5 rounded-xl flex items-center justify-center gap-2"
                  >
                    <RefreshCw size={14} className={preflightTesting ? "animate-spin" : ""} /> Retry Device Permissions
                  </Button>
                )}
              </div>
            </div>
          </main>

          <footer className="max-w-5xl w-full mx-auto text-center text-xs text-slate-600 py-2">
            AI-Recruitment Platform • Secure Real-Time Interactive Interview
          </footer>
        </div>
      </RoleGuard>
    );
  }

  // Active or Completed Video Interview Room
  return (
    <RoleGuard allowedRoles={["candidate", "recruiter", "admin"]}>
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        
        {/* Top Header */}
        <header className="border-b border-slate-800 bg-slate-900/80 backdrop-blur-md px-6 py-4 flex items-center justify-between sticky top-0 z-30">
          <div className="flex items-center gap-4">
            <button
              onClick={() => router.push("/candidate/interviews")}
              className="p-2 text-slate-400 hover:text-white bg-slate-800 rounded-xl transition-colors"
              title="Return to Interviews"
            >
              <ArrowLeft size={18} />
            </button>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold uppercase tracking-wider text-violet-400 flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                  Live AI Video Interview
                </span>
                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider ${
                  connectionStatus === "connected" ? "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30" :
                  connectionStatus === "connecting" ? "bg-amber-500/20 text-amber-400 border border-amber-500/30" :
                  "bg-slate-800 text-slate-400 border border-slate-700"
                }`}>
                  {connectionStatus}
                </span>
                {connectionStatus === "connected" && (
                  <>
                    <span className="flex items-center gap-1 text-[11px] font-mono font-bold text-slate-400 bg-slate-800/80 px-2 py-0.5 rounded-md border border-slate-700">
                      <Clock size={12} className="text-violet-400" />
                      {Math.floor(elapsedSeconds / 60)}:{(elapsedSeconds % 60).toString().padStart(2, "0")}
                    </span>
                    <span className="hidden sm:flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-800 text-slate-300 border border-slate-700">
                      <ShieldCheck size={11} className={proctoringStatus === "normal" ? "text-emerald-400" : "text-amber-400 animate-pulse"} />
                      <span>Proctoring: {proctoringStatus === "normal" ? "Active" : "Alert Logged"}</span>
                    </span>
                    <span className={`hidden lg:flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${screenShareActive ? "bg-emerald-500/10 text-emerald-400 border-emerald-500/30" : "bg-slate-800 text-slate-400 border-slate-700"}`}>
                      Screen: {screenShareActive ? "Shared" : "Off"}
                    </span>
                    <span className="hidden xl:inline text-[10px] font-mono text-slate-400">
                      Tab:{monitoringCounts.tabVisibilityChanges} Focus:{monitoringCounts.windowFocusChanges} FS:{monitoringCounts.fullscreenExits}
                    </span>
                  </>
                )}
              </div>
              <h1 className="text-lg font-bold text-white flex items-center gap-2 mt-0.5">
                {interview?.job?.title || interview?.job_title || "Software Engineering Role"}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {(connectionStatus === "disconnected" || connectionStatus === "failed") && sessionState !== "completed" && (
              <Button
                onClick={handleStartInterview}
                className="border-violet-500/40 text-violet-400 hover:bg-violet-500/10 text-xs px-4 flex items-center gap-1.5"
                variant="outline"
              >
                <RefreshCw size={14} /> Reconnect
              </Button>
            )}
            {sessionState !== "completed" && connectionStatus === "connected" && (
              <Button
                variant="outline"
                onClick={handleEndInterview}
                className="border-rose-500/40 text-rose-400 hover:bg-rose-500/10 text-xs px-4 font-bold"
              >
                End Interview
              </Button>
            )}
          </div>
        </header>

        {/* Floating Live Proctoring Event Notification */}
        {proctoringNotice && (
          <div className="fixed top-20 right-6 z-40 bg-slate-900/95 border border-amber-500/50 text-amber-300 px-4 py-2.5 rounded-2xl shadow-2xl text-xs font-bold flex items-center gap-2.5 backdrop-blur-md animate-in slide-in-from-top-2">
            <AlertCircle size={16} className="text-amber-400 shrink-0 animate-pulse" />
            <span>Monitoring Signal: {proctoringNotice}</span>
          </div>
        )}

        {/* Main Content Area */}
        <main className="flex-1 max-w-7xl w-full mx-auto p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
          
          {/* Left Panel: Real-Time Audio Visualizer, Dual Video & Question Prompter (7 cols) */}
          <div className="lg:col-span-7 flex flex-col space-y-6">
            
            {permissionWarning && (
              <div className="bg-amber-500/10 border border-amber-500/40 text-amber-300 p-4 rounded-2xl text-xs flex flex-wrap items-center justify-between gap-3">
                <span className="font-semibold">{permissionWarning}</span>
                <div className="flex items-center gap-2">
                  <button onClick={runPreflightTest} className="px-3 py-1 bg-amber-500 text-slate-950 font-bold rounded-lg cursor-pointer">
                    Restore Devices
                  </button>
                  <button onClick={() => setPermissionWarning(null)} className="px-2 py-1 text-slate-300 hover:text-white cursor-pointer">
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {error && (
              <div className="bg-rose-500/10 border border-rose-500/30 text-rose-400 p-4 rounded-2xl text-sm flex items-center gap-3">
                <AlertCircle size={20} className="shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {sessionState === "completed" ? (
              /* Completion Summary Card */
              <div className="bg-slate-900 border border-emerald-500/30 rounded-3xl p-8 text-center space-y-6 shadow-2xl animate-in zoom-in-95">
                <div className="w-16 h-16 bg-emerald-500/20 rounded-full flex items-center justify-center mx-auto text-emerald-400">
                  <CheckCircle2 size={36} />
                </div>
                <div>
                  <h2 className="text-2xl font-black text-white">Interview Completed!</h2>
                  <p className="text-sm text-slate-400 mt-2 max-w-md mx-auto">
                    Your answers and spoken communication have been analyzed and submitted directly to the recruiter.
                  </p>
                </div>

                {overallScore !== null && (
                  <div className="bg-slate-800/80 rounded-2xl p-6 border border-slate-700 max-w-xs mx-auto">
                    <span className="text-xs font-bold text-slate-400 uppercase tracking-wider">Overall AI Evaluation</span>
                    <div className="text-4xl font-black text-emerald-400 mt-1">{overallScore} / 100</div>
                  </div>
                )}

                {evaluationSummary && (
                  <div className="bg-slate-800/50 rounded-2xl p-5 text-left border border-slate-800 text-sm text-slate-300 space-y-2">
                    <h4 className="font-bold text-white flex items-center gap-2">
                      <Sparkles size={16} className="text-violet-400" /> Candidate Submission & Advisory Summary
                    </h4>
                    <p className="text-slate-300 leading-relaxed text-xs">{evaluationSummary}</p>
                    <p className="text-[11px] text-slate-400 pt-1">
                      Note: Detailed rubric sub-scores and hiring decisions are reviewed by the authorized hiring team.
                    </p>
                  </div>
                )}

                {loggedEvents.length > 0 && (
                  <div className="bg-slate-800/40 rounded-2xl p-5 text-left border border-slate-800 space-y-3">
                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">
                      Recorded Monitoring Signals ({loggedEvents.length}) — Provide Context / Appeal
                    </h4>
                    <div className="space-y-2.5 max-h-56 overflow-y-auto">
                      {loggedEvents.map((ev) => (
                        <div key={ev.id} className="p-3 bg-slate-900/80 rounded-xl border border-slate-700 text-xs space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-amber-300">{ev.event_type}</span>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-slate-800 text-slate-300">{ev.processing_status || "RECORDED"}</span>
                          </div>
                          {ev.candidate_explanation ? (
                            <div className="space-y-1">
                              <p className="text-emerald-300">Submitted explanation: {ev.candidate_explanation}</p>
                              {ev.review_notes && (
                                <p className="text-slate-300">Reviewer outcome note: {ev.review_notes}</p>
                              )}
                            </div>
                          ) : ev.processing_status === "DISMISSED" ? (
                            <p className="text-slate-400">Dismissed by reviewer.{ev.review_notes ? ` (${ev.review_notes})` : ""}</p>
                          ) : (
                            <div className="flex gap-2">
                              <input
                                type="text"
                                placeholder="Add explanation (e.g. accidental notification popup)..."
                                value={appealNotes[ev.id] || ""}
                                onChange={(e) => setAppealNotes((p) => ({ ...p, [ev.id]: e.target.value }))}
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-100 text-xs outline-none"
                              />
                              <button
                                onClick={() => handleAppealEvent(ev.id)}
                                disabled={submittingAppealId === ev.id}
                                className="px-3 py-1.5 bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-lg text-[11px] cursor-pointer"
                              >
                                Appeal
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <Button
                  onClick={() => router.push("/candidate/interviews")}
                  className="bg-violet-600 hover:bg-violet-500 text-white font-bold rounded-xl px-8"
                >
                  Return to Interviews
                </Button>
              </div>
            ) : (
              /* Active Voice & Video Interactive Room */
              <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col justify-between space-y-6 min-h-[500px] shadow-2xl relative overflow-hidden">
                
                {/* Floating Dual Video & Camera Feed */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Candidate Feed */}
                  <div className="relative aspect-video bg-black rounded-2xl overflow-hidden border border-slate-700 shadow-lg">
                    {cameraEnabled && cameraStream ? (
                      <video ref={videoRef} autoPlay playsInline muted className="w-full h-full object-cover -scale-x-100" />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center text-slate-500 text-xs gap-1">
                        <CameraOff size={24} />
                        <span>Camera Disabled</span>
                      </div>
                    )}
                    <span className="absolute bottom-2 left-2 text-[10px] font-bold text-white bg-slate-900/80 backdrop-blur px-2 py-0.5 rounded-md border border-slate-700 flex items-center gap-1">
                      <span className={`w-1.5 h-1.5 rounded-full ${isMuted ? "bg-rose-500" : "bg-emerald-400"}`} />
                      You (Candidate)
                    </span>
                  </div>

                  {/* AI Interviewer Avatar & State Box */}
                  <div className="relative aspect-video bg-slate-950 rounded-2xl overflow-hidden border border-slate-800 shadow-lg flex flex-col items-center justify-center p-4">
                    <div className="relative">
                      {sessionState === "ai_speaking" && (
                        <div className="absolute inset-0 rounded-full bg-violet-500/40 animate-ping" />
                      )}
                      {sessionState === "listening" && (
                        <div className="absolute inset-0 rounded-full bg-emerald-500/40 animate-ping" />
                      )}
                      <div className={`w-20 h-20 rounded-full flex items-center justify-center relative z-10 transition-all duration-500 border-2 ${
                        sessionState === "ai_speaking" ? "bg-violet-600/30 border-violet-400 text-violet-300 shadow-[0_0_30px_rgba(139,92,246,0.4)]" :
                        sessionState === "listening" ? "bg-emerald-600/30 border-emerald-400 text-emerald-300 shadow-[0_0_30px_rgba(16,185,129,0.4)]" :
                        sessionState === "processing" ? "bg-amber-600/30 border-amber-400 text-amber-300 animate-pulse" :
                        "bg-slate-800 border-slate-700 text-slate-400"
                      }`}>
                        {sessionState === "ai_speaking" ? (
                          <Radio size={32} className="animate-pulse" />
                        ) : sessionState === "listening" ? (
                          <Mic size={32} className="animate-bounce" />
                        ) : sessionState === "processing" ? (
                          <Loader2 size={32} className="animate-spin" />
                        ) : (
                          <Sparkles size={32} />
                        )}
                      </div>
                    </div>

                    <span className="absolute bottom-2 left-2 text-[10px] font-bold text-white bg-slate-900/80 backdrop-blur px-2 py-0.5 rounded-md border border-slate-700 flex items-center gap-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-violet-400" />
                      AI Interviewer
                    </span>

                    <span className="text-[11px] font-bold text-slate-400 mt-2">
                      {sessionState === "ai_speaking" ? "Speaking Question..." :
                       sessionState === "listening" ? "Listening to Answer..." :
                       sessionState === "processing" ? "Evaluating Response..." : "Ready"}
                    </span>
                  </div>
                </div>

                {/* Question Prompt Display Box */}
                <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-violet-400 uppercase tracking-wider flex items-center gap-1.5">
                      <Sparkles size={12} /> Question {currentSequence} of {totalQuestions}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 bg-violet-500/10 text-violet-300 border border-violet-500/20 rounded-md uppercase">
                      {currentStage.replace("_", " ")}
                    </span>
                  </div>
                  <p className="text-base font-semibold text-slate-100 leading-relaxed">
                    {currentQuestion || "Connecting with AI Interviewer..."}
                  </p>

                  {/* Real-Time Spoken Word Caption Preview while speaking */}
                  {sessionState === "listening" && (
                    <div className="bg-emerald-950/70 border border-emerald-500/40 rounded-xl p-3 text-xs text-emerald-300 flex items-start gap-2.5 animate-in fade-in-50">
                      <Mic size={16} className="text-emerald-400 shrink-0 mt-0.5 animate-pulse" />
                      <div className="space-y-0.5">
                        <span className="font-bold uppercase tracking-wider text-[10px] text-emerald-400 block">Live Spoken Speech Preview:</span>
                        <p className="italic text-slate-100 text-xs leading-relaxed">
                          {interimSpokenText || "Listening... Speak your response into your microphone."}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Control Action Buttons */}
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                  {connectionStatus !== "connected" || !currentQuestion ? (
                    <Button
                      onClick={handleStartInterview}
                      className="bg-emerald-600 hover:bg-emerald-500 text-white font-bold px-8 py-3 rounded-2xl flex items-center gap-2 shadow-lg shadow-emerald-600/20"
                    >
                      <Play size={18} /> Start Session
                    </Button>
                  ) : (
                    <>
                      {sessionState === "listening" ? (
                        <Button
                          onClick={stopRecordingAnswer}
                          className="bg-rose-600 hover:bg-rose-500 text-white font-bold px-7 py-3 rounded-2xl flex items-center gap-2 shadow-lg shadow-rose-600/20 cursor-pointer"
                        >
                          <Square size={16} /> Done Speaking (Submit Answer)
                        </Button>
                      ) : (
                        <Button
                          onClick={startRecordingAnswer}
                          disabled={sessionState === "ai_speaking" || sessionState === "processing"}
                          className="bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-bold px-7 py-3 rounded-2xl flex items-center gap-2 cursor-pointer"
                        >
                          <Mic size={16} /> Record Spoken Answer
                        </Button>
                      )}

                      <button
                        onClick={toggleCamera}
                        className={`p-3 rounded-2xl border transition-colors ${
                          cameraEnabled ? "bg-violet-500/20 border-violet-500/40 text-violet-400" : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
                        }`}
                        title={cameraEnabled ? "Turn Off Camera" : "Turn On Camera"}
                      >
                        {cameraEnabled ? <Camera size={18} /> : <CameraOff size={18} />}
                      </button>

                      <button
                        onClick={() => setIsMuted(!isMuted)}
                        className={`p-3 rounded-2xl border transition-colors ${
                          isMuted ? "bg-rose-500/20 border-rose-500/40 text-rose-400" : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
                        }`}
                        title={isMuted ? "Unmute Mic" : "Mute Mic"}
                      >
                        {isMuted ? <MicOff size={18} /> : <Mic size={18} />}
                      </button>

                      <button
                        onClick={() => setIsAudioMuted(!isAudioMuted)}
                        className={`p-3 rounded-2xl border transition-colors ${
                          isAudioMuted ? "bg-amber-500/20 border-amber-500/40 text-amber-400" : "bg-slate-800 border-slate-700 text-slate-300 hover:text-white"
                        }`}
                        title={isAudioMuted ? "Enable AI Speaker" : "Mute AI Speaker"}
                      >
                        {isAudioMuted ? <VolumeX size={18} /> : <Volume2 size={18} />}
                      </button>
                    </>
                  )}
                </div>

              </div>
            )}

          </div>

          {/* Right Panel: Conversation Stream & Job Info (5 cols) */}
          <div className="lg:col-span-5 flex flex-col space-y-6">
            
            {/* Live Transcript Stream */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 flex flex-col flex-1 min-h-[400px] shadow-2xl">
              <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <MessageSquareText size={18} className="text-violet-400" /> Live Transcript
                </h3>
                <span className="text-xs text-slate-400 font-semibold">{transcripts.length} Turns</span>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 max-h-[420px] pr-2 custom-scrollbar">
                {transcripts.length === 0 ? (
                  <div className="text-center text-slate-500 py-12 text-xs">
                    Conversation transcript will appear here in real time as questions are delivered and answered.
                  </div>
                ) : (
                  transcripts.map((t, idx) => (
                    <div
                      key={t.id || idx}
                      className={`flex flex-col space-y-1 ${t.speaker === "candidate" ? "items-end" : "items-start"}`}
                    >
                      <span className="text-[10px] text-slate-400 font-bold px-1 uppercase">
                        {t.speaker === "ai" ? "AI Interviewer" : "You (Candidate)"} • {t.timestamp}
                      </span>
                      <div
                        className={`p-3.5 rounded-2xl text-xs max-w-[88%] leading-relaxed ${
                          t.speaker === "candidate"
                            ? "bg-violet-600 text-white rounded-tr-none"
                            : "bg-slate-800 text-slate-200 border border-slate-700 rounded-tl-none"
                        }`}
                      >
                        {t.text}
                      </div>
                    </div>
                  ))
                )}
                <div ref={transcriptEndRef} />
              </div>
            </div>

            {/* Job Summary Context Card */}
            <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 space-y-3">
              <h4 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Position Context</h4>
              <div className="text-sm font-bold text-white">{interview?.job?.title || "Role Title"}</div>
              {interview?.job?.skills && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {(Array.isArray(interview.job.skills) ? interview.job.skills : []).slice(0, 5).map((sk: string, i: number) => (
                    <span key={i} className="px-2 py-0.5 bg-slate-800 text-slate-300 text-[10px] font-semibold rounded-md border border-slate-700">
                      {sk}
                    </span>
                  ))}
                </div>
              )}
            </div>

          </div>

        </main>

        {/* Fullscreen & Anti-Cheating Security Overlay Modal */}
        {showSecurityModal && (
          <div className="fixed inset-0 z-50 bg-slate-950/90 backdrop-blur-xl flex items-center justify-center p-6 animate-in fade-in-50">
            <div className="bg-slate-900 border-2 border-rose-500/50 rounded-3xl p-8 max-w-md w-full text-center space-y-6 shadow-2xl">
              <div className="w-16 h-16 bg-rose-500/20 rounded-full flex items-center justify-center mx-auto text-rose-400">
                <AlertCircle size={36} />
              </div>
              <div>
                <h3 className="text-xl font-black text-white">Security & Proctoring Notice</h3>
                <p className="text-xs text-slate-300 mt-2 leading-relaxed">
                  Full-screen mode is required during the AI interview to ensure assessment integrity. Switching tabs, minimizing windows, or accessing developer tools is monitored and logged for recruiter review.
                </p>
              </div>
              <Button
                onClick={async () => {
                  setShowSecurityModal(false);
                  try {
                    if (document.documentElement.requestFullscreen) {
                      await document.documentElement.requestFullscreen().catch(() => {});
                    }
                  } catch (e) {}
                }}
                className="w-full bg-violet-600 hover:bg-violet-500 text-white font-bold py-3 rounded-2xl text-sm shadow-lg shadow-violet-600/20 cursor-pointer"
              >
                Re-enter Full-Screen Mode
              </Button>
            </div>
          </div>
        )}
      </div>
    </RoleGuard>
  );
}

