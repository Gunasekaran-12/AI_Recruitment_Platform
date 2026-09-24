import asyncio
import sys
from tests.test_phase10_resume_analysis import test_complete_phase10_ai_resume_analysis_flow

async def main():
    print("Starting Phase 10 End-to-End Test execution...")
    try:
        await test_complete_phase10_ai_resume_analysis_flow()
        print("\nSUCCESS: Phase 10 AI Resume Analysis workflow test passed cleanly!")
    except Exception as e:
        print(f"\nFAILURE: Test failed with error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())
