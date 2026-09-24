"""
Application Logging Configuration
"""

import logging
import sys
from pathlib import Path


def setup_logging(
    level: str = "INFO",
    log_file: str = "logs/app.log",
    log_format: str = "%(asctime)s | %(levelname)s | %(name)s | %(message)s",
):

    # Create log folder
    Path(log_file).parent.mkdir(
        parents=True,
        exist_ok=True
    )

    formatter = logging.Formatter(log_format)


    # Console logging
    console_handler = logging.StreamHandler(sys.stdout)
    console_handler.setFormatter(formatter)


    # File logging
    file_handler = logging.FileHandler(log_file)
    file_handler.setFormatter(formatter)


    logging.basicConfig(
        level=getattr(logging, level),
        handlers=[
            console_handler,
            file_handler
        ]
    )


    logging.getLogger(__name__).info(
        "Logging initialized"
    )