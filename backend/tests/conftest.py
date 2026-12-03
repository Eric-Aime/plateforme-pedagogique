import os
import tempfile

# Les tests utilisent une base dédiée, jamais la base de production
ADRESSE_TEST = os.environ.get("DATABASE_URL_TEST", "postgresql+psycopg2://plateforme:motdepasse@localhost:5432/plateforme_test")
assert "test" in ADRESSE_TEST, "DATABASE_URL_TEST doit désigner une base de test."
os.environ["DATABASE_URL"] = ADRESSE_TEST
os.environ["JWT_SECRET"] = "secret-de-test-a-remplacer-0123456789abcdef"
os.environ["DOSSIER_FICHIERS"] = tempfile.mkdtemp(prefix="plateforme-test-")
os.environ["SMTP_HOTE"] = ""  # courriels écrits dans un dossier, lisibles par les tests

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database import Base, moteur  # noqa: E402
from app.main import app  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def schema_de_test():
    Base.metadata.drop_all(bind=moteur)
    Base.metadata.create_all(bind=moteur)
    yield
    Base.metadata.drop_all(bind=moteur)


@pytest.fixture(autouse=True)
def donnees_propres():
    yield
    with moteur.begin() as connexion:
        for table in reversed(Base.metadata.sorted_tables):
            connexion.execute(table.delete())


@pytest.fixture
def client():
    return TestClient(app)
