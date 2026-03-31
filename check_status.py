import paramiko
c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect('72.61.219.98', username='root', password='kSmp#rUen23G', timeout=15)
_, o, _ = c.exec_command('docker ps --filter name=docflow --format "{{.Names}} {{.Status}}" 2>&1')
print(o.read().decode('utf-8', 'replace'))
c.close()
