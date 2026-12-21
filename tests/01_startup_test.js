module.exports = {

    beforeEach: function (client) {
        client.url(client.launch_url).pause(300);
    },

    'Test Startup': function (client) {

        client.getTitle(function (title) {
            this.assert.ok(title.includes("AToMPM"), "Title is AToMPM");
        });

    },



};