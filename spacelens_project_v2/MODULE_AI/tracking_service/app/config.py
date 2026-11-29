from pydantic_settings import BaseSettings, SettingsConfigDict
import yaml
from functools import lru_cache


class Settings(BaseSettings):
    MODULE_NAME: str = "Tracking Service"
    VERSION: str = "1.1.2"
    APP: str = "gpu"
    APP_ENV: str = "development"
    NODE_ENV: str = "development"

    YOLOV8_CONFIG_PATH: str = "app/configs/yolov8.config.yaml"
    BYTETRACK_CONFIG_PATH: str = "app/configs/bytetrack.config.yaml"

    AI_PORT: int = 8500
    RELOAD: bool = True

    REDIS_URL: str = "redis://localhost:6379/0"
    REDIS_EXPIRE_TIME: int = 3600

    VIDEO_SOURCE: str = "storage/videos/video_1.mp4"

    # OpenCV / RTSP timeouts & concurrency limits
    OPENCV_OPEN_TIMEOUT_MS: int = 5000
    OPENCV_READ_TIMEOUT_MS: int = 5000
    PROBE_TIMEOUT_SEC: float = 6.0
    MAX_CONCURRENT_LIVE_STREAMS: int = 16
    MAX_ACTIVE_AI_PROCESSES: int = 12
    STREAM_MAX_READ_FAILURES: int = 15
    STREAM_MAX_RECONNECT_ATTEMPTS: int = 5

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def is_production(self) -> bool:
        return (
            str(self.APP_ENV).lower() == "production"
            or str(self.NODE_ENV).lower() == "production"
            or not self.RELOAD
        )

    @staticmethod
    @lru_cache(maxsize=10)
    def read_yaml_config(path: str):
        with open(path, 'r', encoding='utf-8') as file:
            config = yaml.safe_load(file)
        return config


settings = Settings()
