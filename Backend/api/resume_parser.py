from io import BytesIO
from pathlib import PurePath
from zipfile import BadZipFile, ZipFile

from docx import Document
from docx.opc.exceptions import PackageNotFoundError
from pypdf import PdfReader
from pypdf.errors import FileNotDecryptedError, PdfReadError, PdfStreamError


MAX_RESUME_SIZE = 5 * 1024 * 1024
MAX_RESUME_TEXT_LENGTH = 40_000
MAX_PDF_PAGES = 30
MAX_DOCX_UNCOMPRESSED_SIZE = 20 * 1024 * 1024
MAX_DOCX_ENTRIES = 2_000


class InvalidResumeFile(ValueError):
    pass


def extract_resume_text(filename: str, content: bytes) -> str:
    extension = PurePath(filename).suffix.lower()
    if len(content) > MAX_RESUME_SIZE:
        raise InvalidResumeFile("The resume must be 5 MB or smaller.")
    if extension not in {".pdf", ".docx"}:
        raise InvalidResumeFile("Choose a PDF or DOCX resume.")

    try:
        if extension == ".pdf":
            reader = PdfReader(BytesIO(content))
            if reader.is_encrypted:
                raise InvalidResumeFile("Password-protected PDFs are not supported.")
            if len(reader.pages) > MAX_PDF_PAGES:
                raise InvalidResumeFile("The resume must have 30 pages or fewer.")
            text = "\n".join(page.extract_text() or "" for page in reader.pages)
        else:
            with ZipFile(BytesIO(content)) as archive:
                entries = archive.infolist()
                if (
                    len(entries) > MAX_DOCX_ENTRIES
                    or sum(entry.file_size for entry in entries) > MAX_DOCX_UNCOMPRESSED_SIZE
                    or "word/document.xml" not in archive.namelist()
                ):
                    raise InvalidResumeFile("The DOCX file is invalid or too large to process.")
            document = Document(BytesIO(content))
            text = "\n".join(paragraph.text for paragraph in document.paragraphs)
            text += "\n" + "\n".join(
                cell.text
                for table in document.tables
                for row in table.rows
                for cell in row.cells
            )
    except InvalidResumeFile:
        raise
    except (PdfReadError, PdfStreamError, FileNotDecryptedError, BadZipFile, PackageNotFoundError, OSError, ValueError):
        raise InvalidResumeFile("The file could not be read. Choose a valid, unprotected PDF or DOCX.") from None

    text = "\n".join(line.strip() for line in text.splitlines() if line.strip())
    if not text:
        raise InvalidResumeFile("No readable text was found in the resume.")
    if len(text) > MAX_RESUME_TEXT_LENGTH:
        text = text[:MAX_RESUME_TEXT_LENGTH]
    return text
