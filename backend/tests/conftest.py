import os

# Safe test-only placeholder; creating an engine does not establish a connection.
os.environ['DATABASE_URL'] = 'postgresql+psycopg://test:placeholder@127.0.0.1:1/test'
os.environ['APP_ENV'] = 'test'
os.environ['CORS_ORIGINS'] = ''
