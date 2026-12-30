"""
Code Execution Sandbox Service
Provides isolated subprocess execution of candidate code solutions for technical coding rounds.
Evaluates pass rates, execution time, and safe output capture with strict timeout enforcement.
"""

import asyncio
import json
import logging
import subprocess
import sys
import tempfile
import textwrap
import time
import os
from typing import Any

logger = logging.getLogger(__name__)


class CodeSandboxService:
    async def execute_code(
        self,
        code: str,
        language: str = "python",
        test_cases: list[dict[str, Any]] | None = None,
        timeout_seconds: float = 3.0
    ) -> dict[str, Any]:
        """Async wrapper executing candidate code in an isolated subprocess."""
        if (language or "python").lower() != "python":
            return {
                "status": "error",
                "output": "",
                "error": f"Language '{language}' is not enabled in the sandbox. Supported: python.",
                "pass_rate": 0.0,
                "execution_time_ms": 0.0,
            }
        return await asyncio.to_thread(
            self.execute_python_code, code, test_cases, timeout_seconds
        )

    def execute_python_code(
        self,
        code: str,
        test_cases: list[dict[str, Any]] | None = None,
        timeout_seconds: float = 3.0
    ) -> dict[str, Any]:
        """
        Executes Python code in a fresh isolated subprocess with restricted builtins and wall-clock timeout.
        """
        if len(code) > 20000:
            return {
                "status": "error",
                "output": "",
                "error": "Code exceeds maximum allowed length (20,000 characters).",
                "pass_rate": 0.0,
                "execution_time_ms": 0.0,
            }

        blocked_tokens = ["import os", "import sys", "import subprocess", "import socket", "__subclasses__", "open(", "eval(", "exec("]
        lower_code = code.lower()
        for token in blocked_tokens:
            if token in lower_code:
                return {
                    "status": "error",
                    "output": "",
                    "error": f"Restricted operation detected in sandbox code: '{token}'.",
                    "pass_rate": 0.0,
                    "execution_time_ms": 0.0,
                }

        start_time = time.time()
        runner_script = textwrap.dedent("""
            import io, json, sys, traceback
            payload = json.loads(sys.stdin.read())
            code_src = payload["code"]
            test_cases = payload.get("test_cases") or []
            output_buffer = io.StringIO()
            safe_builtins = {
                "abs": abs, "all": all, "any": any, "bool": bool, "dict": dict,
                "enumerate": enumerate, "filter": filter, "float": float, "int": int,
                "len": len, "list": list, "map": map, "max": max, "min": min,
                "print": lambda *args, **kwargs: print(*args, file=output_buffer, **kwargs),
                "range": range, "reversed": reversed, "round": round, "set": set,
                "sorted": sorted, "str": str, "sum": sum, "tuple": tuple, "zip": zip,
                "ValueError": ValueError, "TypeError": TypeError, "KeyError": KeyError, "IndexError": IndexError,
            }
            safe_globals = {"__builtins__": safe_builtins}
            local_vars = {}
            passed_tests = 0
            test_results = []
            try:
                exec(compile(code_src, "<candidate_solution>", "exec"), safe_globals, local_vars)
                for idx, tc in enumerate(test_cases):
                    func_name = tc.get("function_name", "solution")
                    func = local_vars.get(func_name) or safe_globals.get(func_name)
                    if not func or not callable(func):
                        test_results.append({"test": idx + 1, "passed": False, "error": f"Function '{func_name}' not defined"})
                        continue
                    try:
                        args = tc.get("args", [])
                        expected = tc.get("expected")
                        result = func(*args) if isinstance(args, list) else func(args)
                        passed = (result == expected)
                        if passed:
                            passed_tests += 1
                        test_results.append({"test": idx + 1, "passed": passed, "output": str(result), "expected": str(expected)})
                    except Exception as te:
                        test_results.append({"test": idx + 1, "passed": False, "error": str(te)})
                print(json.dumps({
                    "status": "success",
                    "output": output_buffer.getvalue()[:2000],
                    "passed_tests": passed_tests,
                    "total_tests": len(test_cases),
                    "test_results": test_results,
                }))
            except Exception as e:
                print(json.dumps({
                    "status": "error",
                    "output": output_buffer.getvalue()[:2000],
                    "error": str(e),
                    "traceback": traceback.format_exc()[:800],
                }))
        """).strip()

        with tempfile.NamedTemporaryFile("w", suffix=".py", delete=False, encoding="utf-8") as tf:
            tf.write(runner_script)
            runner_path = tf.name

        try:
            proc = subprocess.run(
                [sys.executable, "-I", runner_path],
                input=json.dumps({"code": code, "test_cases": test_cases or []}),
                capture_output=True,
                text=True,
                timeout=timeout_seconds,
            )
            execution_time = round((time.time() - start_time) * 1000, 2)
            if proc.returncode == 0 and proc.stdout.strip():
                res = json.loads(proc.stdout.strip().splitlines()[-1])
                total_tests = res.get("total_tests", 0)
                passed_tests = res.get("passed_tests", 0)
                res["pass_rate"] = round((passed_tests / total_tests) * 100, 1) if total_tests > 0 else (100.0 if res.get("status") == "success" else 0.0)
                res["execution_time_ms"] = execution_time
                return res
            return {
                "status": "error",
                "output": proc.stdout[:1000],
                "error": proc.stderr[:500] or "Sandbox execution failed",
                "pass_rate": 0.0,
                "execution_time_ms": execution_time,
            }
        except subprocess.TimeoutExpired:
            execution_time = round((time.time() - start_time) * 1000, 2)
            return {
                "status": "error",
                "output": "",
                "error": f"Execution timed out after {timeout_seconds}s.",
                "pass_rate": 0.0,
                "execution_time_ms": execution_time,
            }
        finally:
            if os.path.exists(runner_path):
                try:
                    os.remove(runner_path)
                except OSError:
                    pass


code_sandbox_service = CodeSandboxService()
code_sandbox = code_sandbox_service
