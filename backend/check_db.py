import sqlite3

conn = sqlite3.connect('surgiflow.db')
cur = conn.cursor()
cur.execute("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name")
tables = cur.fetchall()
print('=== TABELAS E REGISTROS ===')
for t in tables:
    name = t[0]
    cur.execute(f'SELECT COUNT(*) FROM "{name}"')
    count = cur.fetchone()[0]
    print(f'  {name}: {count} registro(s)')
conn.close()
