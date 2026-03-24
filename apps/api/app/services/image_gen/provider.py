from abc import ABC, abstractmethod

class ImageProvider(ABC):
    @abstractmethod
    def generate_background(self, prompt: str) -> bytes:
        ...

    @abstractmethod
    def generate_avatar(self, prompt: str) -> bytes:
        ...
