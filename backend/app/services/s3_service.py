"""
S3 Object Storage Service
Supports uploading resumes and interview recordings to S3 / MinIO object storage with pre-signed URLs.
Includes fallback to local filesystem when S3 storage credentials are not supplied.
"""

import os
import logging
from typing import BinaryIO
from app.core.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()


class S3StorageService:
    def __init__(self):
        self.bucket_name = getattr(settings, "S3_BUCKET_NAME", "ai-recruitment-storage")
        self.endpoint_url = getattr(settings, "S3_ENDPOINT_URL", None)
        self.aws_access_key = getattr(settings, "AWS_ACCESS_KEY_ID", None)
        self.aws_secret_key = getattr(settings, "AWS_SECRET_ACCESS_KEY", None)
        self.region_name = getattr(settings, "AWS_REGION", "us-east-1")
        self.is_s3_available = bool(self.aws_access_key and self.aws_secret_key)

    async def upload_file(
        self,
        file_obj: BinaryIO,
        object_key: str,
        content_type: str = "application/octet-stream"
    ) -> str:
        """
        Uploads file to S3 bucket or local fallback directory.
        Returns storage path / object key.
        """
        if self.is_s3_available:
            try:
                import boto3
                s3_client = boto3.client(
                    "s3",
                    endpoint_url=self.endpoint_url,
                    aws_access_key_id=self.aws_access_key,
                    aws_secret_access_key=self.aws_secret_key,
                    region_name=self.region_name
                )
                file_obj.seek(0)
                s3_client.upload_fileobj(
                    file_obj,
                    self.bucket_name,
                    object_key,
                    ExtraArgs={"ContentType": content_type}
                )
                logger.info(f"File uploaded to S3 bucket {self.bucket_name}: {object_key}")
                return f"s3://{self.bucket_name}/{object_key}"
            except Exception as e:
                logger.warning(f"S3 upload failed ({e}), using local disk fallback.")

        # Local Filesystem Fallback
        local_dir = os.path.join(settings.UPLOAD_DIRECTORY, os.path.dirname(object_key))
        os.makedirs(local_dir, exist_ok=True)
        local_path = os.path.join(settings.UPLOAD_DIRECTORY, object_key)
        
        file_obj.seek(0)
        with open(local_path, "wb") as f:
            f.write(file_obj.read())
            
        logger.info(f"File saved to local storage: {local_path}")
        return local_path

    async def generate_presigned_url(self, object_key: str, expiration: int = 3600) -> str:
        """
        Generates pre-signed URL for S3 objects, or returns local API file download URL.
        """
        if self.is_s3_available and object_key.startswith("s3://"):
            try:
                import boto3
                key = object_key.replace(f"s3://{self.bucket_name}/", "")
                s3_client = boto3.client(
                    "s3",
                    endpoint_url=self.endpoint_url,
                    aws_access_key_id=self.aws_access_key,
                    aws_secret_access_key=self.aws_secret_key,
                    region_name=self.region_name
                )
                url = s3_client.generate_presigned_url(
                    "get_object",
                    Params={"Bucket": self.bucket_name, "Key": key},
                    ExpiresIn=expiration
                )
                return url
            except Exception as e:
                logger.warning(f"Failed to generate pre-signed URL: {e}")

        # Local fallback return URL path
        return f"/api/v1/resumes/{object_key}/download"


s3_storage_service = S3StorageService()
