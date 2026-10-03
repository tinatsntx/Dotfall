// Local-only SQLite adapter for testing the production Worker SQL; never bundled.
import {DatabaseSync} from 'node:sqlite';
import {readFile,readdir} from 'node:fs/promises';
export async function localDatabase(filename=':memory:'){
 const sqlite=new DatabaseSync(filename);
 sqlite.exec('CREATE TABLE IF NOT EXISTS _local_migrations (name TEXT PRIMARY KEY)');
 for(const file of (await readdir(new URL('../drizzle/',import.meta.url))).filter(f=>f.endsWith('.sql')).sort()){
  if(sqlite.prepare('SELECT name FROM _local_migrations WHERE name=?').get(file))continue;
  sqlite.exec('BEGIN');try{sqlite.exec(await readFile(new URL('../drizzle/'+file,import.meta.url),'utf8'));sqlite.prepare('INSERT INTO _local_migrations VALUES (?)').run(file);sqlite.exec('COMMIT');}catch(e){sqlite.exec('ROLLBACK');throw e;}
 }
 function prepare(sql,values=[]){
  const execute=()=>{const results=sqlite.prepare(sql).all(...values);return {results,success:true,meta:{changes:Number(sqlite.prepare('SELECT changes() AS changes').get().changes)}};};
  return {bind(...bound){return prepare(sql,bound);},async all(){return execute();},async first(){return execute().results[0]??null;},async run(){return execute();},execute};
 }
 return {prepare,async batch(statements){sqlite.exec('BEGIN');try{const result=statements.map(s=>s.execute());sqlite.exec('COMMIT');return result;}catch(e){sqlite.exec('ROLLBACK');throw e;}},close(){sqlite.close();}};
}
