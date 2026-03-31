import paramiko, time

client = paramiko.SSHClient()
client.set_missing_host_key_policy(paramiko.AutoAddPolicy())
client.connect('72.61.219.98', username='root', password='kSmp#rUen23G', timeout=30)

def run(cmd, timeout=30, raise_on_error=False):
    _, out, err = client.exec_command(cmd, timeout=timeout)
    o = out.read().decode('utf-8', errors='replace').strip()
    e = err.read().decode('utf-8', errors='replace').strip()
    return (o + ('\n[e] ' + e if e else '')).strip()

print("=== Containers docflow ===")
print(run('docker ps -a --filter name=docflow --format "table {{.Names}}\t{{.Status}}"'))

print("\n=== Build em andamento? ===")
print(run("docker ps -a | grep -i build || echo '(nenhum build ativo)'"))

print("\n=== Logs do build/app (ultimas 15 linhas) ===")
print(run("docker logs --tail 15 docflow-app 2>&1 || docker compose -f /root/sistemas/apps/docflow/docker-compose.prod.yml logs --tail 15 app 2>&1 || echo 'sem logs'"))

print("\n=== Status geral docflow ===")
print(run("cd /root/sistemas/apps/docflow && docker compose -f docker-compose.prod.yml ps 2>&1"))

client.close()
