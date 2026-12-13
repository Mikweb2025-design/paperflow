#!/usr/bin/env python3
"""Private LAN phone lab. Fresh isolated Nextcloud; never edits the other lab/production volumes."""
from pathlib import Path
import argparse,ipaddress,json,os,re,secrets,subprocess,time
root=Path(__file__).resolve().parent
p=argparse.ArgumentParser();p.add_argument('--ip',help='RFC1918 IPv4 address of this computer');a=p.parse_args()
if a.ip:host=a.ip
else:host=json.loads(subprocess.check_output(['ip','-j','route','get','1.1.1.1'],text=True))[0]['prefsrc']
ip=ipaddress.ip_address(host)
if ip.version!=4 or not any(ip in ipaddress.ip_network(n) for n in ['10.0.0.0/8','172.16.0.0/12','192.168.0.0/16']):raise SystemExit('Choose this computer\'s private LAN IPv4 with --ip')
envfile=root/'.env';saved={}
if envfile.exists():saved=dict(line.split('=',1) for line in envfile.read_text().splitlines() if '=' in line)
saved.update(PHONE_LAN_IP=host)
for key in ['PHONE_ADMIN_PASSWORD','PHONE_PASSWORD']:saved.setdefault(key,secrets.token_urlsafe(24))
envfile.write_text(''.join(k+'='+v+'\n' for k,v in saved.items()));envfile.chmod(0o600)
local=root/'.local';public=local/'public';public.mkdir(parents=True,exist_ok=True)
(local/'Caddyfile').write_text('''{
 auto_https disable_redirects
 default_sni '''+host+'''
 skip_install_trust
 admin off
}
https://'''+host+''' {
 tls internal
 reverse_proxy nextcloud:80
}
''')
def docker(*args,**kwargs):return subprocess.check_output(['docker','--context','default',*args],text=True,**kwargs).strip()
def occ(*args,**kwargs):return docker('exec','-u','www-data','paperflow-phone-proof-nextcloud-1','php','occ',*args,**kwargs)
compose=['compose','-f',str(root/'compose.yaml')]
docker(*compose,'up','-d','nextcloud','https','certificate')
# Bind-mounted configuration changes are not detected by compose up.
docker(*compose,'restart','https')
for attempt in range(120):
 try:
  status=json.loads(occ('status','--output=json',stderr=subprocess.DEVNULL))
  if status.get('installed'):break
 except (ValueError,subprocess.CalledProcessError):pass
 time.sleep(2)
else:raise SystemExit('Nextcloud installation did not finish; inspect the local container log')
if status.get('needsDbUpgrade'):occ('upgrade')
occ('app:enable','paperflow')
proxy=docker('inspect','--format','{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}','paperflow-phone-proof-https-1')
for key,value in [('overwriteprotocol','https'),('overwritecondaddr','^'+re.escape(proxy)+'$'),('overwrite.cli.url','https://'+host+':18443'),('paperflow_phone_scan_url','https://'+host+':18443/apps/paperflow/scan')]:occ('config:system:set',key,'--value='+value)
occ('config:system:set','trusted_domains','2','--value='+host)
occ('config:system:set','trusted_proxies','0','--value='+proxy)
try:occ('user:info','phonescan',stderr=subprocess.DEVNULL)
except subprocess.CalledProcessError:
 env=os.environ.copy();env['OC_PASS']=saved['PHONE_PASSWORD']
 docker('exec','-u','www-data','-e','OC_PASS','paperflow-phone-proof-nextcloud-1','php','occ','user:add','--password-from-env','phonescan',env=env)
for key,value in [('autofile','0'),('lang','de'),('onboarded','1'),('notify_review','0')]:occ('user:setting','phonescan','paperflow',key,value)
occ('background:cron')
docker(*compose,'up','-d','cron')
# Export only the public CA. Private keys remain in the Docker PKI volume.
docker('cp','paperflow-phone-proof-https-1:/data/caddy/pki/authorities/local/root.crt',str(local/'root.crt'))
subprocess.check_call(['openssl','x509','-in',str(local/'root.crt'),'-outform','DER','-out',str(public/'paperflow-local-ca.cer')])
fingerprint=subprocess.check_output(['openssl','x509','-in',str(local/'root.crt'),'-noout','-fingerprint','-sha256'],text=True).strip()
url='https://'+host+':18443/apps/paperflow/scan';bootstrap='http://'+host+':18091/'
subprocess.check_call(['node',str(root/'qr.cjs'),url,bootstrap,str(public)])
(public/'index.html').write_text('''<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Paperflow Handy-Test</title><body style="font:18px system-ui;max-width:680px;margin:24px auto;padding:16px"><h1>Paperflow im lokalen WLAN testen</h1><p>Dieser Zugang gehört zur separaten lokalen Testinstanz.</p><ol><li><a href="paperflow-local-ca.cer">Öffentliches Testzertifikat laden</a>.</li><li>Auf dem iPhone: Einstellungen → Allgemein → VPN und Geräteverwaltung → geladenes Profil installieren.</li><li>Allgemein → Info → Zertifikatsvertrauenseinstellungen: diesem Testzertifikat vertrauen.</li><li><a href="'''+url+'''">Scanner über HTTPS öffnen</a>, mit dem lokalen Testkonto anmelden und die Kamera erlauben.</li><li>In Safari: Teilen → Zum Home-Bildschirm, gegebenenfalls „Als Web-App öffnen“.</li></ol><p>Nur diesem selbst eingerichteten Laborzertifikat vertrauen. Fingerabdruck am Computer vergleichen; nach dem Test das Profil entfernen.</p><pre style="overflow-wrap:anywhere;white-space:pre-wrap">'''+fingerprint+'''</pre><h2>Scanner öffnen</h2><img src="scanner-qr.svg" alt="QR-Code zum Scanner" width="260"><p>Keine Zugangsdaten sind in den QR-Codes oder auf dieser Seite enthalten.</p></body></html>''')
(local/'phone-login.txt').write_text('Scanner: '+url+'\nEinrichtung: '+bootstrap+'\nBenutzer: phonescan\nPasswort: '+saved['PHONE_PASSWORD']+'\n'+fingerprint+'\n');(local/'phone-login.txt').chmod(0o600)
print(json.dumps({'scanner':url,'certificateSetup':bootstrap,'publicCertificate':str(public/'paperflow-local-ca.cer'),'fingerprint':fingerprint,'privateLoginFile':str(local/'phone-login.txt')},indent=2))
