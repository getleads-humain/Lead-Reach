// Ask Windows to discover a missing system root under its automatic root update policy.
// Peer certificates only enter an in-memory collection of untrusted candidates. Disable
// AIA so a peer cannot direct CryptoAPI to an arbitrary address outside browser policy.
#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <wincrypt.h>

int blood_windows_chain(const unsigned char *data, size_t size) {
    if (!size || size > 16384) return 0;
    HCERTSTORE extra = CertOpenStore(CERT_STORE_PROV_MEMORY, 0, 0, 0, NULL);
    if (!extra) return 0;
    PCCERT_CONTEXT leaf = NULL;
    PCCERT_CHAIN_CONTEXT chain = NULL;
    CERT_CHAIN_PARA opts = {0};
    int ok = 0;
    // A leaf followed by its issuers, each with a big-endian length prefix.
    for (unsigned count = 0; size; ++count) {
        if (size < 4 || count >= 9) goto done;
        DWORD len = ((DWORD)data[0] << 24) | ((DWORD)data[1] << 16) | ((DWORD)data[2] << 8) | data[3];
        data += 4;
        size -= 4;
        if (!len || len > size) goto done;
        if (!leaf) {
            leaf = CertCreateCertificateContext(X509_ASN_ENCODING, data, len);
            if (!leaf) goto done;
        } else if (!CertAddEncodedCertificateToStore(extra, X509_ASN_ENCODING, data, len, CERT_STORE_ADD_ALWAYS, NULL)) {
            goto done;
        }
        data += len;
        size -= len;
    }
    opts.cbSize = sizeof(opts);
    LPSTR usage = szOID_PKIX_KP_SERVER_AUTH;
    opts.RequestedUsage.dwType = USAGE_MATCH_TYPE_AND;
    opts.RequestedUsage.Usage.cUsageIdentifier = 1;
    opts.RequestedUsage.Usage.rgpszUsageIdentifier = &usage;
    if (CertGetCertificateChain(NULL, leaf, NULL, extra, &opts, CERT_CHAIN_DISABLE_AIA, NULL, &chain)) {
        ok = chain->TrustStatus.dwErrorStatus == CERT_TRUST_NO_ERROR;
        CertFreeCertificateChain(chain);
    }
done:
    if (leaf) CertFreeCertificateContext(leaf);
    CertCloseStore(extra, 0);
    return ok;
}
