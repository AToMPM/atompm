/* This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
*  Copyright 2011 by the AToMPM team and licensed under the LGPL
*  See COPYING.lesser and README.md in the root of this project for full details
*/

/* Knows which file the model on the canvas belongs to and whether it has
	unsaved changes, and backs it up.

	The current file is in the global __saveas, which is undefined for an unnamed
	model. Loading and saving themselves are in _loadModel() and _saveModel() */

ModelFile = function(){

	/* backups of models that were never saved: each has its own file in the user
		folder... older versions used '.autosave.model' for all of them */
	const UNNAMED_BACKUP = /^\/?\.autosave-unnamed\.[^\/]*\.model$/;
	const OLD_UNNAMED_BACKUP = '.autosave.model';

	/* the backup of the current model, if it is unnamed... undefined until its
		first autosave */
	let unnamed_backup;

	/* whether the current model was opened from a backup and not saved since...
		until then, autosave must not change the file it is a backup of */
	let from_backup = false;

	/* maps the name the server gives each loaded model to its file... an insert
		gives the model a new name but not a new file, so both names share one
		entry */
	const files = {};

	// the load this window asked for last, until its RESETM step arrives
	let last_load;

	let saved = true;

	// whether the user is being asked about a newer backup
	let offering_backup = false;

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

	/* the time tells the user which backup is which, the random part keeps
		windows apart that are backed up in the same second */
	function newUnnamedBackup()
	{
		const now = new Date();
		const pad = n => String(n).padStart(2,'0');
		const date = [now.getFullYear(),pad(now.getMonth()+1),pad(now.getDate())].join('-');
		const time = [now.getHours(),now.getMinutes(),now.getSeconds()].map(pad).join('-');
		const random = Math.random().toString(36).slice(2,6);
		return '/.autosave-unnamed.'+date+'_'+time+'_'+random+'.model';
	}

	/**
	 * Returns the backup file for the current model
	 */
	this.getBackup = function()
	{
		if( ! __saveas )
			return (unnamed_backup ??= newUnnamedBackup());

		const matches = __saveas.match(/(.*\/)(.*)/);
		return matches[1]+'.autosave.'+matches[2];
	};

	/**
	 * Returns whether a file is a backup, of a named or an unnamed model
	 * @param fname the file, with or without its folder
	 */
	this.isBackup = function(fname)
	{
		return /^\.autosave(-unnamed)?\.(.*\.)?model$/.test(fname.split('/').pop());
	};

	/**
	 * Returns the backup of the current model if it is unnamed and was backed up
	 */
	this.getUnnamedBackup = function()
	{
		return unnamed_backup;
	};

	/**
	 * Call when the server has saved the model to a file other than its backup.
	 * If the model was unnamed, its backup moves to the trash
	 * @param backup the backup it had as an unnamed model, undefined if none
	 * @param saveas the file the model was saved to
	 */
	this.finishSave = function(backup,saveas)
	{
		// another model may have been loaded in the meantime
		if( __saveas == saveas )
			from_backup = false;

		if( ! backup )
			return;

		if( unnamed_backup == backup )
			unnamed_backup = undefined;

		// the user can choose the backup itself as the file to save to
		if( backup.replace(/^\//,'') == saveas.replace(/^\//,'') )
			return;

		moveToTrash(backup);
	};

	function moveToTrash(backup)
	{
		DataUtils.deleteFromCloud(
			HttpUtils.url(backup+'.file',__NO_WID),
			(statusCode,resp) => {
				if( ! utils.isHttpSuccessCode(statusCode) )
					console.warn('could not remove '+backup+' :: '+resp);
			});
	}

	/**
	 * Asks whether to open the backup of the model that was just loaded instead.
	 * If not, the backup moves to the trash. Autosave waits for the answer, as it
	 * would replace the backup
	 * @param date the date of the backup, in ms
	 */
	this.offerBackup = function(date)
	{
		const backup = ModelFile.getBackup();
		offering_backup = true;
		WindowManagement.openDialog(
			__NEWER_BACKUP,
			{'date': new Date(date).toLocaleString(undefined,{'dateStyle':'medium','timeStyle':'short'})},
			open => {
				offering_backup = false;
				if( open )
					_loadModel(backup);
				else
					moveToTrash(backup);
			});
	};

	/**
	 * Returns the file that a loaded model is saved to: for a backup, the file
	 * it is a backup of, or undefined if it is the backup of an unnamed model
	 * @param fname the file that is loaded
	 */
	this.getSaveas = function(fname)
	{
		const name = fname.split('/').pop();
		if( name == OLD_UNNAMED_BACKUP || name.match(UNNAMED_BACKUP) )
			return undefined;

		const matches = fname.match(/(.*)\.autosave\.(.+\.model)/);
		return matches ? matches[1]+matches[2] : fname;
	};

	/**
	 * Call before asking the server to load a model
	 * @param fname the file to load
	 * @return the load, for finishLoad()
	 */
	this.startLoad = function(fname)
	{
		last_load = {
			'model': HttpUtils.url(fname,__NO_WID),
			'old_saveas': __saveas,
			'old_backup': unnamed_backup,
			'old_from_backup': from_backup,
			'saveas': ModelFile.getSaveas(fname),
			// keep using an opened backup, unless it's in another folder (the trash)
			'backup': fname.match(UNNAMED_BACKUP) ? fname : undefined,
			'from_backup': ModelFile.isBackup(fname)};
		return last_load;
	};

	/**
	 * Call when the server has loaded the model
	 * @param load the load returned by startLoad()
	 */
	this.finishLoad = function(load)
	{
		__saveas = load['saveas'];
		unnamed_backup = load['backup'];
		from_backup = load['from_backup'];
		ModelFile.setSaved(! from_backup);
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
	 * model's file, or its backup if it is unnamed. If the file isn't known, the
	 * model becomes unnamed.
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
		old_file['backup'] = own_load ? own_load['old_backup'] : unnamed_backup;
		old_file['from_backup'] = own_load ? own_load['old_from_backup'] : from_backup;

		// 'insert' is an offset, which can be 0
		if( typeof step['insert'] == 'number' )
		{
			files[step['new_name']] = old_file;
			ModelFile.setSaved(false);
			return;
		}

		if( own_load )
		{
			files[step['new_name']] = {
				'saveas': own_load['saveas'],
				'backup': own_load['backup'],
				'from_backup': own_load['from_backup']};
			last_load = undefined;
		}
		const file = files[step['new_name']] || {};
		__saveas = file['saveas'];
		unnamed_backup = file['backup'];
		from_backup = Boolean(file['from_backup']);
		ModelFile.setSaved(Boolean(step['load']) && ! from_backup);
	};

	/**
	 * Automatically saves the current model, if it has unsaved changes.
	 *
	 * If mode == backup, save the current model into a backup file
	 * If mode == overwrite, overwrite the current file model. An unnamed model,
	 * or one opened from a backup, is saved into a backup file until the user
	 * saves it
	 */
	function autosave(mode)
	{
		if( __disconnected || __loading || offering_backup || saved )
			return;

		if( mode == 'backup' || (mode == 'overwrite' && (! __saveas || from_backup)) )
			_saveModel(ModelFile.getBackup(),true);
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
