"""
Resume Parser Service

Handles text extraction from PDF and DOCX documents with robust multi-library fallback mechanisms.
"""

import io
import logging
import os
import re

logger = logging.getLogger(__name__)


class ResumeParserService:
    """
    Parser service dedicated to extracting plain text content from resume file formats.
    """

    def extract_text_from_pdf(self, file_source: str | bytes) -> str:
        """
        Extracts plain text from a PDF file path or binary bytes buffer.
        Tries PyMuPDF (fitz), then pypdf, with a regex binary string fallback.
        """
        # Try PyMuPDF (fitz)
        try:
            import fitz  # PyMuPDF
            if isinstance(file_source, bytes):
                doc = fitz.open(stream=file_source, filetype="pdf")
            else:
                doc = fitz.open(file_source)
            
            text_parts = [page.get_text() for page in doc]
            full_text = "\n".join(text_parts).strip()
            if full_text:
                return full_text
        except Exception as e:
            logger.debug(f"PyMuPDF extraction failed or not installed: {e}")

        # Fallback to pypdf
        try:
            import pypdf
            if isinstance(file_source, bytes):
                reader = pypdf.PdfReader(io.BytesIO(file_source))
            else:
                reader = pypdf.PdfReader(file_source)
            
            text_parts = [page.extract_text() or "" for page in reader.pages]
            full_text = "\n".join(text_parts).strip()
            if full_text:
                return full_text
        except Exception as e:
            logger.debug(f"pypdf extraction failed or not installed: {e}")

        # Final Fallback: Extract ASCII printable strings from raw bytes
        try:
            if isinstance(file_source, str):
                with open(file_source, "rb") as f:
                    raw_bytes = f.read()
            else:
                raw_bytes = file_source

            strings = re.findall(rb"[\x20-\x7E]{4,}", raw_bytes)
            extracted = "\n".join([s.decode("ascii", errors="ignore") for s in strings])
            return extracted.strip()
        except Exception as e:
            logger.error(f"Fallback raw PDF extraction failed: {e}")
            return ""

    def extract_text_from_docx(self, file_source: str | bytes) -> str:
        """
        Extracts plain text from a DOCX file path or binary bytes buffer using python-docx.
        """
        try:
            import docx
            if isinstance(file_source, bytes):
                doc = docx.Document(io.BytesIO(file_source))
            else:
                doc = docx.Document(file_source)

            full_text = [para.text for para in doc.paragraphs if para.text.strip()]
            
            # Also extract text from tables if present
            for table in doc.tables:
                for row in table.rows:
                    row_text = " | ".join([cell.text.strip() for cell in row.cells if cell.text.strip()])
                    if row_text:
                        full_text.append(row_text)

            return "\n".join(full_text).strip()
        except Exception as e:
            logger.debug(f"python-docx extraction failed: {e}")

        # Stdlib DOCX ZIP XML extraction fallback
        try:
            import zipfile
            import xml.etree.ElementTree as ET
            if isinstance(file_source, bytes):
                zf_ctx = zipfile.ZipFile(io.BytesIO(file_source), "r")
            else:
                zf_ctx = zipfile.ZipFile(file_source, "r")
            with zf_ctx as zf:
                if "word/document.xml" in zf.namelist():
                    xml_bytes = zf.read("word/document.xml")
                    root = ET.fromstring(xml_bytes)
                    texts = [el.text for el in root.iter() if el.tag.endswith("}t") and el.text]
                    if texts:
                        return " ".join(texts).strip()
        except Exception as zip_err:
            logger.debug(f"DOCX XML zip extraction failed: {zip_err}")

        # Fallback to raw bytes printable text search
        try:
            if isinstance(file_source, str):
                with open(file_source, "rb") as f:
                    raw_bytes = f.read()
            else:
                raw_bytes = file_source

            strings = re.findall(rb"[\x20-\x7E]{4,}", raw_bytes)
            extracted = "\n".join([s.decode("ascii", errors="ignore") for s in strings])
            return extracted.strip()
        except Exception as e:
            logger.error(f"Fallback raw DOCX extraction failed: {e}")
            return ""

    def extract_resume_text(self, file_path: str, file_type: str | None = None) -> str:
        """
        Main entry point. Determines format by file extension / MIME type and extracts text.
        """
        if not os.path.exists(file_path):
            raise FileNotFoundError(f"Resume file not found at: {file_path}")

        file_type_str = (file_type or "").lower()
        file_path_str = file_path.lower()

        if "pdf" in file_type_str or file_path_str.endswith(".pdf"):
            return self.extract_text_from_pdf(file_path)
        elif "word" in file_type_str or "docx" in file_type_str or file_path_str.endswith(".docx") or file_path_str.endswith(".doc"):
            return self.extract_text_from_docx(file_path)
        else:
            # Fallback text file read
            try:
                with open(file_path, "r", encoding="utf-8", errors="ignore") as f:
                    return f.read().strip()
            except Exception as e:
                logger.error(f"Failed to read file as plain text: {e}")
                return ""
