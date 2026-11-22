"""Create the first administrator interactively, without password CLI arguments."""

from getpass import getpass
from sqlalchemy import select
from app.core.config import get_settings
from app.core.security import hash_password
from app.db.session import build_engine, build_session_factory
from app.models import User
from app.schemas.auth import RegisterInput


def main():
    engine = build_engine(get_settings())
    try:
        with build_session_factory(engine)() as db:
            if db.scalar(select(User.id).where(User.role == "admin")):
                raise SystemExit("An administrator already exists.")
            name = input("Administrator name: ")
            email = input("Administrator email: ")
            password = getpass("New password (12+ characters): ")
            if password != getpass("Confirm password: "):
                raise SystemExit("Passwords differ")
            data = RegisterInput(
                full_name=name, email=email, password=password, role="student"
            )
            if db.scalar(select(User.id).where(User.email == str(data.email))):
                raise SystemExit("Email already exists")
            db.add(
                User(
                    full_name=data.full_name,
                    email=data.email,
                    password_hash=hash_password(password),
                    role="admin",
                )
            )
            db.commit()
            print("Administrator created.")
    finally:
        engine.dispose()


if __name__ == "__main__":
    main()
