const {FactorQuality1700000000003}=require('../backend/dist/database/migrations/1700000000003-FactorQuality');
const {FactorVersions1700000000002}=require('../backend/dist/database/migrations/1700000000002-FactorVersions');
const {DataSource}=require('typeorm');
const {VerifiedAnalytics1700000000000}=require('../backend/dist/database/migrations/1700000000000-VerifiedAnalytics');
const {TaxableNights1700000000001}=require('../backend/dist/database/migrations/1700000000001-TaxableNights');
const {UserEntity,SavedReportEntity}=require('../backend/dist/database/entities');
if(!process.env.DATABASE_URL)throw new Error('DATABASE_URL required');
(async()=>{const db=new DataSource({type:'postgres',url:process.env.DATABASE_URL,entities:[UserEntity,SavedReportEntity],synchronize:false,migrations:[VerifiedAnalytics1700000000000,TaxableNights1700000000001,FactorVersions1700000000002,FactorQuality1700000000003]});await db.initialize();try{const applied=await db.runMigrations();console.log(JSON.stringify({applied:applied.map(x=>x.name)}));}finally{await db.destroy();}})().catch(error=>{console.error(error.message);process.exit(1)});
