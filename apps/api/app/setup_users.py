#!/usr/bin/env python3
"""FydBlock — User Setup Script (PostgreSQL)."""
import getpass, sys
from datetime import datetime, timezone
import bcrypt as _bcrypt
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.config import DATABASE_URL
from app.db.models import Base, User

engine = create_engine(DATABASE_URL)
Base.metadata.create_all(bind=engine)
Session = sessionmaker(bind=engine)


def setup():
    db = Session()
    print("\n" + "=" * 50)
    print("  FydBlock — User Setup")
    print("=" * 50 + "\n")

    while True:
        username = input("  Username (or 'done'): ").strip()
        if username.lower() == "done":
            break

        existing = db.query(User).filter(User.username == username).first()
        if existing:
            ans = input(f"  User '{username}' exists. Update password? [y/N]: ").strip().lower()
            if ans != "y":
                continue

        password = getpass.getpass("    Password: ")
        if len(password) < 6:
            print("    Password must be >= 6 chars")
            continue
        confirm = getpass.getpass("    Confirm:  ")
        if password != confirm:
            print("    Passwords don't match")
            continue

        pw_hash = _bcrypt.hashpw(password.encode(), _bcrypt.gensalt()).decode()
        now = datetime.now(timezone.utc)

        if existing:
            existing.password_hash = pw_hash
            existing.updated_at = now
        else:
            db.add(User(username=username, password_hash=pw_hash))

        db.commit()
        print(f"    Done: {username}\n")

    db.close()
    print("\nSetup complete!\n")


if __name__ == "__main__":
    setup()
