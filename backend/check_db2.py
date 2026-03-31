import sqlite3

conn = sqlite3.connect('surgiflow.db')
cur = conn.cursor()

print('=== USUARIO ===')
cur.execute('SELECT id, email, role FROM users')
for r in cur.fetchall(): print(r)

print('=== ORGANIZACAO ===')
cur.execute('SELECT id, name FROM organizations')
for r in cur.fetchall(): print(r)

print('=== DOCTOR ===')
cur.execute('SELECT id, name, crm_number, specialty FROM doctors')
for r in cur.fetchall(): print(r)

print('=== PIPELINE ===')
cur.execute('SELECT id, name FROM pipelines')
for r in cur.fetchall(): print(r)

print('=== PIPELINE STAGES ===')
cur.execute('SELECT id, name, "order" FROM pipeline_stages')
for r in cur.fetchall(): print(r)

print('=== CRM STAGES ===')
cur.execute('SELECT id, name, "order" FROM crm_stages')
for r in cur.fetchall(): print(r)

print('=== BUDGETS ===')
cur.execute('SELECT id, patient_name, status, total_amount FROM budgets')
for r in cur.fetchall(): print(r)

conn.close()
