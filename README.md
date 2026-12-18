
## Tests automatisés
Les tests utilisent une base PostgreSQL dédiée, distincte de la production. Créez-la (par exemple `plateforme_test`), puis :

    pip install -r requirements-dev.txt
    set DATABASE_URL_TEST=postgresql+psycopg2://plateforme:motdepasse@localhost:5432/plateforme_test
    pytest

Les tests couvrent la connexion (RG04), la rotation des jetons (RG03), l'inscription et la réinitialisation par code,
la visibilité par groupe (RG28), la règle des devoirs (RG10), l'affectation (RG08), le versionnage (RG14),
l'accès aux salles (RG26), les présences (RG27), le délégué unique (RG07) et la synchronisation.
