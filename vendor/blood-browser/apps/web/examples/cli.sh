# Run it with npx, nothing to install
npx -y @context-dot-dev/blood-browser html example.com

# Or install the command, for everything below
npm install -g @context-dot-dev/blood-browser

# A page's HTML, after its JavaScript has run
blood-browser html example.com

# The whole page as a picture
blood-browser screenshot example.com --full-page -o page.png

# Anything else, in JavaScript
blood-browser eval example.com --script 'document.title'

# Data in the shape you ask for
blood-browser extract example.com --spec '{"about":"p","more":{"selector":"a","attr":"href"}}'
