import os

from dotenv import load_dotenv
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from .models import Base

load_dotenv()

SQLALCHEMY_DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./data.db")

#For PostgreSQL (when ready for production BEYOND MVP):
##SQLALCHEMY_DATABASE_URL = "postgresql://user:password@localhost/dbname"

connect_args = {"check_same_thread": False} if SQLALCHEMY_DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args=connect_args)

#SessionLocal: factor for creating DB sessions
#Session meaning open/closiing a connection
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

#Create all tables if they don't exist
def init_db():
    """
    Runned once at start up to create db tables
    """
    Base.metadata.create_all(bind=engine)

#Dependency  for FastAPI routes
def get_db():
    """
    Creates a db session for each req
    Automatically closes when finished
    

    Usage in routes:
    @app.get("/items"):
    def read_items(db: Session = Depends(get_db)):
        ...
    """
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
        
