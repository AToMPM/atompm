.. _troubleshooting:

Troubleshooting
===============

#. I'm stuck in edge editing mode!

It sometimes happens you are stuck in edge editing mode and cannot get out. This is frustrating because you cannot save your model. There is, however, the possibility to call client functions from the console directly. Simply type *_saveModel()* in the console and you save the current state of the model.

If for some reason this did not work, restart AToMPM. **Do not load your model**. Instead, load the *.autosave.<model-name>.model* file, which is AToMPM's way of backing up your work. The file window hides backups: tick *show backups* below the folder names to see the ones in the current folder. A backup is in the same folder as its model. It will contain a recent version of your model, but not necessarily the latest. It opens under the name of the model, with unsaved changes. The model itself only changes once you save.

If you had never saved the model, its backup is called *.autosave-unnamed.<date>.model*, with the date and time of its first backup, and is in your main folder. It opens as an unnamed model. Once you save it under a name of your own, the backup is moved to the *_Trash_* folder. Older versions of AToMPM used *.autosave.model* for all unnamed models.

#. AToMPM says "lost connection to back-end"!

This happens when the server stops or your computer was suspended. Your session on the server has ended, so changes can no longer be saved from this window. Reload the page to start a new session.

To recover your work, load the *.autosave.<model-name>.model* file **before** you load the model itself, as described above.
