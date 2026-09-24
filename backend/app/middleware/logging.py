"""
Request Logging Middleware
"""

import time
import logging

from starlette.middleware.base import BaseHTTPMiddleware
from fastapi import Request


logger = logging.getLogger(__name__)


class RequestLoggingMiddleware(BaseHTTPMiddleware):

    async def dispatch(self, request: Request, call_next):

        start_time = time.time()

        response = await call_next(request)

        process_time = time.time() - start_time

        logger.info(
            "%s %s completed in %.4f seconds - Status %s",
            request.method,
            request.url.path,
            process_time,
            response.status_code,
        )

        return response