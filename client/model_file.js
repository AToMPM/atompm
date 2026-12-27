/* This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
*  Copyright 2011 by the AToMPM team and licensed under the LGPL
*  See COPYING.lesser and README.md in the root of this project for full details
*/

/* Knows which file the model on the canvas belongs to and whether it has
	unsaved changes, and backs it up.

	The current file is in the global __saveas, which is undefined for an unnamed
	model. Loading and saving themselves are in _loadModel() and _saveModel() */

ModelFile = function(){

	// the backup of a model that was never saved
	const UNNAMED_BACKUP = '.autosave.model';

	/* maps the name the server gives each loaded model to its file... an insert
		gives the model a new name but not a new file, so both names share one
		entry */
	const files = {};

	// the load this window asked for last, until its RESETM step arrives
	let last_load;

	let saved = true;

	/**
	 * Returns whether the current model has no unsaved changes
	 */
	this.isSaved = function()
	{
		return saved;
	};

	/**
	 * Sets whether the current model has no unsaved changes, and shows it and the
	 * current file in the window title
	 */
	this.setSaved = function(is_saved)
	{
		saved = is_saved;
		WindowManagement.setWindowTitle();
	};

	/**
	 * Returns the backup file for a model
	 * @param saveas the file of the model, undefined if it is unnamed
	 */
	this.getBackup = function(saveas)
	{
		if( ! saveas )
			return UNNAMED_BACKUP;

		const matches = saveas.match(/(.*\/)(.*)/);
		return matches[1]+'.autosave.'+matches[2];
	};

	/**
	 * Returns the file that a loaded model is saved to: for a backup, the file
	 * it is a backup of, or undefined if it is the backup of an unnamed model
	 * @param fname the file that is loaded
	 */
	this.getSaveas = function(fname)
	{
		if( fname.split('/').pop() == UNNAMED_BACKUP )
			return undefined;

		const matches = fname.match(/(.*)\.autosave\.(.+\.model)/);
		return matches ? matches[1]+matches[2] : fname;
	};

	/**
	 * Call before asking the server to load a model
	 * @param fname the file to load
	 */
	this.startLoad = function(fname)
	{
		last_load = {
			'model': HttpUtils.url(fname,__NO_WID),
			'old_saveas': __saveas,
			'saveas': ModelFile.getSaveas(fname)};
	};

	/**
	 * Call when the server could not load the model
	 */
	this.cancelLoad = function()
	{
		last_load = undefined;
	};

	/**
	 * Keeps __saveas and the saved state matched to the model on the canvas when
	 * a RESETM step replaces it: undoing or redoing a load brings back that
	 * model's file. If the file isn't known, the model becomes unnamed.
	 *
	 * @param step the RESETM step
	 */
	this.handleReset = function(step)
	{
		// the state sent when joining a session has no names
		if( step['new_name'] == undefined )
		{
			ModelFile.setSaved(Boolean(step['load']));
			return;
		}

		/* the answer to our own load can arrive before or after this step, so
			__saveas may already be the new file */
		const own_load = step['load'] && last_load &&
			step['new_name'].startsWith(last_load['model']) ? last_load : undefined;

		const old_file = (files[step['old_name']] ??= {});
		old_file['saveas'] = own_load ? own_load['old_saveas'] : __saveas;

		// 'insert' is an offset, which can be 0
		if( typeof step['insert'] == 'number' )
		{
			files[step['new_name']] = old_file;
			ModelFile.setSaved(false);
			return;
		}

		if( own_load )
		{
			files[step['new_name']] = {'saveas': own_load['saveas']};
			last_load = undefined;
		}
		__saveas = files[step['new_name']]?.['saveas'];
		// our own load is only unnamed when it opened the backup of an unnamed model
		ModelFile.setSaved(Boolean(step['load'] && ! (own_load && ! __saveas)));
	};

	/**
	 * Automatically saves the current model, if it has unsaved changes.
	 *
	 * If mode == backup, save the current model into a backup file
	 * If mode == overwrite, overwrite the current file model. An unnamed model
	 * is saved into a backup file, and stays unnamed
	 */
	function autosave(mode)
	{
		if( __disconnected || __loading || saved )
			return;

		if( mode == 'backup' || (mode == 'overwrite' && ! __saveas) )
			_saveModel(ModelFile.getBackup(__saveas),true);
		else if( mode == 'overwrite' )
			_saveModel(__saveas);
	}

	/**
	 * Launches the autosave daemon, which automatically tries to
	 * save the model based on the interval stored in the preferences
	 * array
	 */
	this.launchAutosave = function()
	{
		if( __prefs['autosave-delay']['value'] > 0 )
			window.setInterval(
					autosave,
					__prefs['autosave-delay']['value'] * 1000,
					__prefs['autosave-mode']['value']);
	};

	return this;
}();
