import {register} from 'node:module';
// Fictional bootstrap users for tests only. Production never imports this file.
process.env.SOE_PILOT_OWNER='exampleadmin';process.env.SOE_BOOTSTRAP_ADMINS='exampleadmin,exampleadmin2';process.env.SOE_RECOVERY_ADMINS='exampleadmin';process.env.ACCESS_CONCERN_RECIPIENTS='exampleadmin@mit.edu,exampleadmin2@mit.edu';
register('./private-config-loader.mjs',import.meta.url);
