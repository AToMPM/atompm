.. _troubleshooting:

Troubleshooting
===============

#. I'm stuck in edge editing mode!

It sometimes happens you are stuck in edge editing mode and cannot get out. This is frustrating because you cannot save your model. There is, however, the possibility to call client functions from the console directly. Simply type *_saveModel()* in the console and you save the current state of the model.

If for some reason this did not work, restart AToMPM. **Do not load your model**. Instead, load the *.autosave.<model-name>.model* file, which is AToMPM's way of backing up your work. It will contain a recent version of your model, but not necessarily the latest.

If you had never saved the model, its backup is called *.autosave.model*. It opens as an unnamed model, so save it under a name of your own: the next unnamed model you work on is backed up to the same file.

#. AToMPM says "lost connection to back-end"!

This happens when the server stops or your computer was suspended. Your session on the server has ended, so changes can no longer be saved from this window. Reload the page to start a new session.

To recover your work, load the *.autosave.<model-name>.model* file **before** you load the model itself, as described above.
