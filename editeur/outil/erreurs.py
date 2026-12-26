class Refus(Exception):
    """Une demande que l'outil refuse, avec un message pour la personne."""

    def __init__(self, message: str, code: int = 400, problemes: list[str] | None = None):
        super().__init__(message)
        self.code, self.problemes = code, problemes or []
