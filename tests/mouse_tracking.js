

function track_mouse(client) {
    client.execute(function () {
        // https://gist.github.com/primaryobjects/70087610d9aef0f4bddbe2101dda7649

        // Create mouse following image.
        var seleniumFollowerImg = document.createElement("img");

        // Set image properties.
        seleniumFollowerImg.setAttribute('src', 'data:image/png;base64,'
            + 'iVBORw0KGgoAAAANSUhEUgAAABQAAAAeCAQAAACGG/bgAAAAAmJLR0QA/4ePzL8AAAAJcEhZcwAA'
            + 'HsYAAB7GAZEt8iwAAAAHdElNRQfgAwgMIwdxU/i7AAABZklEQVQ4y43TsU4UURSH8W+XmYwkS2I0'
            + '9CRKpKGhsvIJjG9giQmliHFZlkUIGnEF7KTiCagpsYHWhoTQaiUUxLixYZb5KAAZZhbunu7O/PKf'
            + 'e+fcA+/pqwb4DuximEqXhT4iI8dMpBWEsWsuGYdpZFttiLSSgTvhZ1W/SvfO1CvYdV1kPghV68a3'
            + '0zzUWZH5pBqEui7dnqlFmLoq0gxC1XfGZdoLal2kea8ahLoqKXNAJQBT2yJzwUTVt0bS6ANqy1ga'
            + 'VCEq/oVTtjji4hQVhhnlYBH4WIJV9vlkXLm+10R8oJb79Jl1j9UdazJRGpkrmNkSF9SOz2T71s7M'
            + 'SIfD2lmmfjGSRz3hK8l4w1P+bah/HJLN0sys2JSMZQB+jKo6KSc8vLlLn5ikzF4268Wg2+pPOWW6'
            + 'ONcpr3PrXy9VfS473M/D7H+TLmrqsXtOGctvxvMv2oVNP+Av0uHbzbxyJaywyUjx8TlnPY2YxqkD'
            + 'dAAAAABJRU5ErkJggg==');
        seleniumFollowerImg.setAttribute('id', 'selenium_mouse_follower');
        seleniumFollowerImg.setAttribute('style', 'position: absolute; z-index: 99999999999; pointer-events: none;');

        // Add mouse follower to the web page.
        document.body.appendChild(seleniumFollowerImg);

        // Track mouse movements and re-position the mouse follower.
        // capture phase on window: sees every move, even ones the page's own
        // handlers stop from propagating; plain DOM, so no jQuery needed
        window.addEventListener('mousemove', function (e) {
            seleniumFollowerImg.style.left = e.pageX + 'px';
            seleniumFollowerImg.style.top = e.pageY + 'px';
        }, true);

        // log every button event with its target, to logs/<test>_browser.log
        // (the flag lets helpers check the logger is still installed)
        window.__mouse_logging = true;

        // the browser log gives uncaught errors only a location (0:0 when the
        // throwing frame came from a WebDriver call), so log their stack too
        window.addEventListener('error', function (e) {
            console.log('uncaught: ' + e.message + ' | ' + (e.error && e.error.stack));
        }, true);
        ['mousedown', 'mouseup', 'click'].forEach(function (type) {
            window.addEventListener(type, function (e) {
                var t = e.target;
                var desc = t ? (t.tagName + (t.id ? '#' + t.id : '')) : 'none';
                console.log('mouse ' + type + ' button=' + e.button
                    + ' at (' + e.pageX + ', ' + e.pageY + ') on ' + desc);
            }, true);
        });

    });
}

module.exports = {
    '@disabled': true,
    track_mouse
};