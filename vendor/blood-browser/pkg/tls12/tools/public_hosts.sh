#!/bin/sh
# One handshake per host. No request, retries or redirects. Usage: public_hosts.sh PROBE [host...]
set -eu
probe=$1; shift
[ "$#" -gt 0 ] || set -- www.mit.edu www.12306.cn www.craigslist.org www.usp.br www.gov.pl \
    www.openbsd.org www.loc.gov www.ox.ac.uk www.tum.de www.gnu.org www.ietf.org www.aeat.es \
    www.usps.com www.gutenberg.org www.freebsd.org www.x.org www.uct.ac.za www.un.org www.iitb.ac.in www.nature.com
for name do
    timeout 25 "$probe" "$name" 443 --alpn http/1.1 || printf 'host=%s exit=%s\n' "$name" "$?"
done
