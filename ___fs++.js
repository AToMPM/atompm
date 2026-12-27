/* This file is part of AToMPM - A Tool for Multi-Paradigm Modelling
*  Copyright 2011 by the AToMPM team and licensed under the LGPL
*  See COPYING.lesser and README.md in the root of this project for full details
*/


/* this file contains platform-oblivious wrappers for various windows and unix 
	commands... it's purpose is to hide ugly platform-specific details and to 
  	provide higher-level functions that those provided by nodejs' fs module */

var _cp = require('child_process'),
	_os = require('os'),
	_fs = require('fs'),
	_crypto = require('crypto');


/* NOTE:: because microsoft has apparently diversified into hiring comedians,
			 robocopy can succeed with non-0 exit codes */
exports.cp =
	function(src,dest,callback)
	{
		//guard against injection
		src = src.split(';')[0];
		dest = dest.split(';')[0];

		switch(_os.type())
		{
			case 'Windows_NT' :
				_cp.exec('robocopy "'+src+'" "'+dest+'" /e',
					function(err,stdout,stderr)
					{
						if( err && err.code == 1 )
							callback(undefined,stdout,stderr);
						else
							callback(err,stdout,stderr);
					});
				break;

			case 'Linux'  :
			case 'Darwin' :
				_cp.exec('cp -R "'+src+'" "'+dest+'"',callback);
				break;

			default:
				throw 'unsupported OS :: '+_os.type();
		}
	};



/* NOTE :: in MS-DOS dir, results are absolute windows paths... these must be 
			  converted to unix paths and relativized to the atompm root 
 
 	NOTE :: in both cases, the return value's last entry is '\n'... we slice it
			  off to avoid dumb problems when later on when splitting on '\n' */
exports.findfiles =
	function(dir,callback)
	{
		//guard against injection
		dir = dir.split(';')[0];

		const results = [];

		function walkDir(currentDir, done) {
			results.push(currentDir + '/');
			_fs.readdir(currentDir, {withFileTypes: true}, function(err, entries) {
				if (err) {
					done(err);
					return;
				}

				if (entries.length === 0) {
					done(null);
					return;
				}

				let remaining = entries.length;
				let errored = false;

				entries.forEach(function(entry) {
					const fullPath = currentDir + '/' + entry.name;
					if (entry.isDirectory()) {
						walkDir(fullPath, function(walkErr) {
							if (errored) return;
							if (walkErr) { errored = true; done(walkErr); return; }
							if (--remaining === 0) done(null);
						});
					} else {
						results.push(fullPath);
						if (--remaining === 0 && !errored) done(null);
					}
				});
			});
		}

		walkDir(dir, function(err) {
			if (err)
				callback(err,'','');
			else
				callback(undefined,results.join('\n'),'');
		});
	};



/* make a directory and any missing parents; one that already exists is fine */
exports.mkdirs =
	function(dir,callback)
	{
		//guard against injection
		dir = dir.split(';')[0];

		_fs.mkdir(dir, {recursive: true, mode: 0o744}, function(err) {callback(err);});
	};



/* replace a file's contents in one step, so that a crash or a full disk can't
	leave it half written */
exports.replaceFile =
	function(path,data,callback)
	{
		const tmp = path + '.' + _crypto.randomUUID() + '.tmp';
		const fail = err => _fs.rm(tmp, {force: true}, () => callback(err));

		_fs.writeFile(tmp, data, {flush: true}, err => {
			if( err )
				fail(err);
			else
				_fs.rename(tmp, path, err => err ? fail(err) : callback());
		});
	};



exports.mv =
	function(src,dest,callback)
	{
		//guard against injection
		src = src.split(';')[0];
		dest = dest.split(';')[0];

		let split_string = src.split('/');
		_fs.rename(src, dest + split_string[split_string.length-1],callback);
	};



exports.rmdirs =
	function(dir,callback)
	{
		//guard against injection
		dir = dir.split(';')[0];

		_fs.rmdir(dir, callback)
	};

// http://stackoverflow.com/questions/18052762/remove-directory-which-is-not-empty
exports.deleteFolderRecursive = function(path) {
	//guard against injection
	path = path.split(';')[0];

	if( _fs.existsSync(path) ) {
		_fs.readdirSync(path).forEach(function(file,index){
			let curPath = path + "/" + file;
			if(_fs.lstatSync(curPath).isDirectory()) { // recurse
				exports.deleteFolderRecursive(curPath);
			} else { // delete file
				_fs.unlinkSync(curPath);
			}
		});
		_fs.rmdirSync(path);
	}
};
	
	

