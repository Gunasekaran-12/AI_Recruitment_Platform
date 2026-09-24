import sys
import os

sys.path.insert(0, os.path.abspath("backend"))

try:
    from app.main import app
    print("SUCCESS: FastAPI app imported successfully!")
    print(f"Total routes registered: {len(app.routes)}")
    for route in app.routes:
        if hasattr(route, "path"):
            print(f"  {route.methods if hasattr(route, 'methods') else ''} {route.path}")
except Exception as e:
    import traceback
    print("ERROR: Failed to import FastAPI app!")
    traceback.print_exc()
