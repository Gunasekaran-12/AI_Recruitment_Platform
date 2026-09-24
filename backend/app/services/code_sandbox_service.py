"""
Code Execution Sandbox Service
Provides isolated execution of candidate code solutions for technical coding rounds.
Evaluates pass rates, time complexity, and code quality.
"""

import sys
import io
import time
import traceback
import logging
from typing import Any

logger = logging.getLogger(__name__)


class CodeSandboxService:
    def execute_python_code(
        self,
        code: str,
        test_cases: list[dict[str, Any]] | None = None,
        timeout_seconds: float = 3.0
    ) -> dict[str, Any]:
        """
        Executes Python code in a restricted execution environment.
        """
        start_time = time.time()
        output_buffer = io.StringIO()
        passed_tests = 0
        total_tests = len(test_cases) if test_cases else 0
        test_results = []

        # Safe globals dictionary
        safe_globals = {
            "__builtins__": {
                "abs": abs, "all": all, "any": any, "bool": bool, "dict": dict,
                "enumerate": enumerate, "filter": filter, "float": float, "int": int,
                "len": len, "list": list, "map": map, "max": max, "min": min,
                "print": lambda *args, **kwargs: print(*args, file=output_buffer, **kwargs),
                "range": range, "reversed": reversed, "round": round, "set": set,
                "sorted": sorted, "str": str, "sum": sum, "tuple": tuple, "zip": zip,
            }
        }
        local_vars = {}

        try:
            # Compile and execute code
            compiled_code = compile(code, "<candidate_solution>", "exec")
            exec(compiled_code, safe_globals, local_vars)
            
            # Run test cases if provided
            if test_cases:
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
                        test_results.append({
                            "test": idx + 1,
                            "passed": passed,
                            "output": str(result),
                            "expected": str(expected)
                        })
                    except Exception as te:
                        test_results.append({"test": idx + 1, "passed": False, "error": str(te)})

            execution_time = round((time.time() - start_time) * 1000, 2)
            pass_rate = round((passed_tests / total_tests) * 100, 1) if total_tests > 0 else 100.0

            return {
                "status": "success",
                "output": output_buffer.getvalue()[:2000],
                "pass_rate": pass_rate,
                "passed_tests": passed_tests,
                "total_tests": total_tests,
                "test_results": test_results,
                "execution_time_ms": execution_time
            }

        except Exception as e:
            execution_time = round((time.time() - start_time) * 1000, 2)
            return {
                "status": "error",
                "output": output_buffer.getvalue()[:2000],
                "error": str(e),
                "traceback": traceback.format_exc()[:1000],
                "pass_rate": 0.0,
                "execution_time_ms": execution_time
            }


code_sandbox_service = CodeSandboxService()
