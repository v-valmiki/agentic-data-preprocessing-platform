import os
import subprocess
from urllib.parse import urlsplit, urlunsplit

import psycopg
from psycopg import sql


def isolated_database_url(source_url: str, database_name: str) -> str:
    parsed = urlsplit(source_url)
    admin_url = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, parsed.query, parsed.fragment))
    with psycopg.connect(admin_url, autocommit=True) as connection:
        exists = connection.execute(
            "SELECT 1 FROM pg_database WHERE datname = %s", (database_name,)
        ).fetchone()
        if not exists:
            connection.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(database_name)))
    return urlunsplit((parsed.scheme, parsed.netloc, f"/{database_name}", parsed.query, parsed.fragment))


def main() -> None:
    runtime_env = os.environ.copy()
    runtime_env["DATABASE_URL"] = isolated_database_url(
        runtime_env["DATABASE_URL"], runtime_env.get("NUMA_DATABASE_NAME", "numa")
    )
    subprocess.run(
        ["redis-server", "--daemonize", "yes", "--save", "", "--appendonly", "no", "--bind", "127.0.0.1"],
        check=True,
        env=runtime_env,
    )
    subprocess.Popen(
        ["celery", "-A", "app.tasks", "worker", "--loglevel=INFO"],
        cwd="/worker",
        env=runtime_env,
    )
    subprocess.run(["alembic", "upgrade", "head"], cwd="/api", check=True, env=runtime_env)
    os.execvpe(
        "uvicorn",
        [
            "uvicorn",
            "app.main:app",
            "--host",
            "0.0.0.0",
            "--port",
            runtime_env.get("PORT", "8000"),
        ],
        runtime_env,
    )


if __name__ == "__main__":
    main()
