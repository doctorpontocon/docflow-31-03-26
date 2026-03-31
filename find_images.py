import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('72.61.219.98', username='root', password='kSmp#rUen23G', timeout=15)
_, o, e = c.exec_command('cd /root/sistemas/apps/docflow && docker compose -f docker-compose.prod.yml up -d --build 2>&1 | tail -30')
print(o.read().decode('utf-8', 'replace'))
print(e.read().decode('utf-8', 'replace'))
c.close()

