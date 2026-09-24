import asyncio
import sys
from tests.test_realtime_ai_interview import test_realtime_ai_interview_workflow

async def main():
    print("Starting Real-Time AI Interview Workflow Test execution...")
    try:
        await test_realtime_ai_interview_workflow()
        print("\nSUCCESS: Real-Time AI Interview workflow test passed cleanly!")
    except Exception as e:
        print(f"\nFAILURE: Test failed with error: {e}")
        import traceback
        traceback.print_exc()
        sys.exit(1)

if __name__ == "__main__":
    asyncio.run(main())
