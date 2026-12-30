"""One ordered action plan, interpreted by every client. No browser code in plans."""
# One word means click. Other actions take an element ID and/or a literal.
# Assertions are on observable state, not return values from the fixture.
LOGIN = ['fill name ada', 'fill pin 123', 'login', 'text welcome Hello ada']
TEA = LOGIN + ['fill q tea', 'find', 'text result Tea $4']
CART = TEA + ['add', 'text total $4']
ORDER = CART + ['checkout', 'text bill Due $4', 'confirm', 'text paid Paid $4']
UP = ['upload file', 'send', 'text saved order.txt saved']
FIRST = ['bottom', 'text batch1 More products 1']
HELP = ['open help', 'text support Returns']
REWARD = ['frame', 'claim', 'text claim Claimed']

FLOWS = {
    # Identity and server state
    'sign-in': LOGIN + ['account', 'text identity Ada Lovelace'],
    'bad-pin': ['fill name ada', 'fill pin 999', 'login', 'text denied Invalid login', 'retry', 'text login Sign in'],
    'retry-login': ['fill name grace', 'login', 'text denied Invalid login', 'retry'] + LOGIN,
    'remember': LOGIN + ['reload', 'text welcome Hello ada', 'account', 'text identity Ada Lovelace'],
    'logout': LOGIN + ['logout', 'text login Sign in', 'visit account', 'text denied Sign in first'],
    'access-control': ['visit account', 'text denied Sign in first', 'retry'] + LOGIN + ['visit account', 'text identity Ada Lovelace'],
    # Search and results
    'search': TEA + ['details', 'text description Loose leaf'],
    'no-results': LOGIN + ['fill q spoon', 'find', 'text result No matches', 'text total $0'],
    'refine': LOGIN + ['fill q xyz', 'find', 'text result No matches', 'fill q mug', 'find', 'text result Mug $6'],
    'case-fold': LOGIN + ['fill q TEA', 'find', 'text result Tea $4', 'details', 'text description Loose leaf'],
    'favourite': TEA + ['star', 'text star Saved', 'reload', 'text favourite Tea'],
    'unfavourite': TEA + ['star', 'text favourite Tea', 'star', 'text favourite None'],
    # Cart and orders
    'add': CART + ['text units 1 item'],
    'quantity': CART + ['add', 'text units 2 items', 'text total $8'],
    'remove': CART + ['add', 'minus', 'text total $4', 'minus', 'text total $0'],
    'mixed-cart': CART + ['fill q mug', 'find', 'text result Mug $6', 'add', 'text total $10'],
    'clear-cart': CART + ['add', 'clear', 'text units 0 items', 'text total $0'],
    'empty-checkout': LOGIN + ['checkout', 'text bill Empty cart'],
    'coupon': CART + ['fill coupon SAVE', 'apply', 'text total $3', 'checkout', 'confirm', 'text paid Paid $3'],
    'invalid-coupon': CART + ['fill coupon BAD', 'apply', 'text promo Invalid code', 'text total $4'],
    'cancel-checkout': CART + ['checkout', 'text bill Due $4', 'cancel', 'text bill Cancelled', 'text total $4'],
    'checkout': ORDER,
    'gift': CART + ['gift', 'text total $5', 'checkout', 'confirm', 'text paid Paid $5'],
    'two-items': CART + ['add', 'checkout', 'text bill Due $8', 'confirm', 'text paid Paid $8'],
    # Infinite scroll and SPA navigation
    'infinite': FIRST + ['bottom', 'text batch2 More products 2', 'bottom', 'text batch3 More products 3'],
    'scroll-return': FIRST + ['top', 'text login Sign in', 'bottom', 'text batch2 More products 2'],
    'lazy-detail': FIRST + ['view1', 'text batch1 Selected 1'],
    'spa-back': ['offers', 'path /offers', 'back', 'path /market', 'text section Store'],
    'spa-forward': ['offers', 'path /offers', 'back', 'path /market', 'forward', 'text section Offers'],
    'spa-sections': ['offers', 'text section Offers', 'news', 'text section News', 'back', 'text section Offers'],
    'spa-state': ['fill name ada', 'offers', 'back', 'path /market', 'fill pin 123', 'login', 'text welcome Hello ada'],
    # Files; download also checks bytes in a fresh directory
    'upload': UP + ['text download Get receipt'],
    'upload-empty': ['send', 'text denied Missing order', 'retry', 'text send Upload'],
    'download': UP + ['download download'],
    # New windows and cross-origin frames
    'popup': HELP + ['close', 'text section Store'],
    'popup-link': HELP + ['policy', 'text policyText Free within 30 days', 'close', 'text section Store'],
    'popup-session': LOGIN + ['open profile', 'text identity Ada Lovelace', 'close', 'text welcome Hello ada'],
    'frame': REWARD + ['parent', 'text section Store'],
    'frame-reset': REWARD + ['reset', 'text claim Claim', 'parent', 'text login Sign in'],
    'frame-message': REWARD + ['parent', 'text points 10 points'],
}
