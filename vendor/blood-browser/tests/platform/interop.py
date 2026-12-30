"""Cross-check WebCrypto RSA and EC operations against Python cryptography.

The test generates disposable keys locally. The browser only sees HTML
fixtures over a net.Handle.offline() and runs the native WebCrypto bindings.
No private key or signature is written to a log or to the repository.
"""
import base64
import json
from pathlib import Path
import subprocess
import sys
import tempfile

from cryptography.hazmat.primitives import hashes, serialization as ser
from cryptography.hazmat.primitives.asymmetric import ec, ed25519, padding, rsa, utils, x25519


def b64(data):
    return base64.b64encode(data).decode()


def private_der(k):
    return b64(k.private_bytes(ser.Encoding.DER, ser.PrivateFormat.PKCS8, ser.NoEncryption()))


def public_der(k):
    return b64(k.public_bytes(ser.Encoding.DER, ser.PublicFormat.SubjectPublicKeyInfo))


def check(exe, **data):
    js = """
const config = CONFIG;
const s = crypto.subtle, alg=config.alg, raw = x => Uint8Array.from(atob(x), c => c.charCodeAt(0));
const encode = b => btoa(String.fromCharCode(...new Uint8Array(b)));
async function crossCheck() {
    if (config.generate) {
        const pair = await s.generateKey({...alg,publicExponent:new Uint8Array([1,0,1])},true,['sign','verify']);
        return encode(await s.exportKey('pkcs8',pair.privateKey));
    }
    const priv = await s.importKey("pkcs8", raw(config.private), alg, true, [config.secretUse]);
    const pub = await s.importKey("spki", raw(config.public), alg, true, config.publicUse ? [config.publicUse] : []);
    if (priv.type !== "private" || pub.type !== "public") throw Error("type");
    if (encode(await s.exportKey("spki",pub)) !== config.public) throw Error("SPKI export");
    if (alg.name.startsWith("RSA")) {
        const jwk = await s.exportKey("jwk", priv);
        const copy = await s.importKey("jwk", jwk, alg, true, [config.secretUse]);
        if (encode(await s.exportKey("pkcs8", copy)) !== config.private) throw Error("PKCS8 export");
        // A public-key match must never authorize different CRT fields.
        jwk.dp = "AQ";
        let rejected = false;
        try { await s.importKey("jwk", jwk, alg, true, [config.secretUse]); }
        catch (e) { rejected = e.name === "DataError"; }
        if (!rejected) throw Error("inconsistent key accepted");
    }
    if (config.secretUse === "decrypt") {
        const clear = await s.decrypt(alg,priv,raw(config.input));
        if (encode(clear) !== config.message) throw Error("OAEP decrypt");
        return encode(await s.encrypt(alg,pub,raw(config.message)));
    }
    if (config.secretUse === "deriveBits")
        return encode(await s.deriveBits({name:alg.name, public:pub},priv,null));
    if (!await s.verify(alg,pub,raw(config.input),raw(config.message))) throw Error("verify");
    if (await s.verify(alg,pub,raw(config.input),new Uint8Array(0))) throw Error("wrong message");
    return encode(await s.sign(alg,priv,raw(config.message)));
}
crossCheck().then(x=>window.__bbDone={ok:x}, e=>window.__bbDone={error:e.name});
""".replace('CONFIG', json.dumps(data))
    with tempfile.TemporaryDirectory() as work:
        root = Path(work)
        path = root / 'case.html'
        path.write_text('<!doctype html><script>' + js + '</script>')
        manifest = root / 'list'
        manifest.write_text(f'check.html\t{path}\n')
        p = subprocess.run([exe, manifest, '5000'], capture_output=True, timeout=30, check=True)
        _, encoded = p.stdout.split(b'\t', 1)
        result = json.loads(json.loads(encoded))
        if not result or 'ok' not in result:
            raise RuntimeError('No valid browser result: ' + data['alg']['name'])
        return base64.b64decode(result['ok'], validate=True)


def main(exe):
    msg = b'platform interop'
    sha = hashes.SHA256()
    # Offline fixture entropy is deterministic: verify the export in memory
    # only. This is a throwaway test key, never for a real operation.
    generated = check(exe, alg=dict(name='RSA-PSS', hash='SHA-256', modulusLength=2048), generate=True)
    parsed = ser.load_der_private_key(generated, password=None)
    assert parsed.key_size == 2048 and parsed.public_key().public_numbers().e == 65537
    print('generated RSA PKCS8 OK')
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    pub = key.public_key()
    for name, mode in [
            ('RSA-PSS', padding.PSS(mgf=padding.MGF1(sha), salt_length=17)),
            ('RSASSA-PKCS1-v1_5', padding.PKCS1v15()),
            ('RSA-OAEP', padding.OAEP(mgf=padding.MGF1(sha), algorithm=sha, label=None))]:
        enc = name == 'RSA-OAEP'
        data = pub.encrypt(msg, mode) if enc else key.sign(msg, mode, sha)
        out = check(exe, alg=dict(name=name, hash='SHA-256', saltLength=17),
                    private=private_der(key), public=public_der(pub), input=b64(data),
                    message=b64(msg), publicUse='encrypt' if enc else 'verify',
                    secretUse='decrypt' if enc else 'sign')
        if enc:
            assert key.decrypt(out, mode) == msg
        else:
            pub.verify(out, msg, mode, sha)
        print(name, 'OK')
    for curve, c in [('P-256', ec.SECP256R1()), ('P-384', ec.SECP384R1()), ('P-521', ec.SECP521R1())]:
        key, other = ec.generate_private_key(c), ec.generate_private_key(c)
        n = (c.key_size + 7) // 8
        r, s = utils.decode_dss_signature(key.sign(msg, ec.ECDSA(sha)))
        out = check(exe, alg=dict(name='ECDSA', namedCurve=curve, hash='SHA-256'),
                    private=private_der(key), public=public_der(key.public_key()),
                    message=b64(msg), input=b64(r.to_bytes(n,'big') + s.to_bytes(n,'big')),
                    publicUse='verify', secretUse='sign')
        sig = utils.encode_dss_signature(int.from_bytes(out[:n],'big'), int.from_bytes(out[n:],'big'))
        key.public_key().verify(sig, msg, ec.ECDSA(sha))
        out = check(exe, alg=dict(name='ECDH', namedCurve=curve), private=private_der(key),
                    public=public_der(other.public_key()), secretUse='deriveBits')
        assert key.exchange(ec.ECDH(),other.public_key()) == out
        print('ECDSA and ECDH', curve, 'OK')
    ed = ed25519.Ed25519PrivateKey.generate()
    out = check(exe, alg=dict(name='Ed25519'), private=private_der(ed),
                public=public_der(ed.public_key()), message=b64(msg),
                input=b64(ed.sign(msg)), publicUse='verify', secretUse='sign')
    ed.public_key().verify(out, msg)
    print('Ed25519 OK')
    key, other = x25519.X25519PrivateKey.generate(), x25519.X25519PrivateKey.generate()
    out = check(exe, alg=dict(name='X25519'), private=private_der(key),
                public=public_der(other.public_key()), secretUse='deriveBits')
    assert key.exchange(other.public_key()) == out
    print('X25519 OK')


if __name__ == '__main__':
    main(sys.argv[1])
