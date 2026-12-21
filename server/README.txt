Gridiron Dynasty accounts server (log-in and cloud saves) - setup on kilo04

It runs beside the Raidbound accounts server and does not change it.
Raidbound uses port 8787 at the root of the Funnel address; this one uses port 8790 under /gridiron.

1. Copy this whole "server" folder to kilo04 (MobaXterm SFTP is fine), for example to ~/gridiron-setup
2. On kilo04:
     cd ~/gridiron-setup
     bash install.sh
3. Publish it with Tailscale Funnel on its own path:
     sudo tailscale funnel --bg --set-path /gridiron http://127.0.0.1:8790
4. Check it from any browser:
     https://kilo04.tail14c65d.ts.net/gridiron/api/health      should show {"ok":true,...}
   And check Raidbound still answers at https://kilo04.tail14c65d.ts.net/api/health

Handy commands
  sudo systemctl status gridiron-accounts       is it running?
  sudo journalctl -u gridiron-accounts -f       live log

Data: /home/dude/gridiron-accounts/data  (users/ and saves/<user>/<save id>/)
Each save keeps the previous version as save.prev.gz. Finished seasons are stored once in seasons/<year>.gz.
Passwords are stored only as scrypt hashes.

Nightly backup (optional, recommended): add this line with  crontab -e  (change /mnt/backup to your second disk)
  15 3 * * * rsync -a /home/dude/gridiron-accounts/data/ /mnt/backup/gridiron-accounts/
