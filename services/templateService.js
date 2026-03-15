import {
    env,
    user,
    axios,
    color,
    s3,crypto,
    db,jsonify,
    responseCodes,
    router,fs,path,
    encrypt, decrypt,
    print, log, logError
} from './coreServices.js';

/**
 * @file templateService.js
 * Provides an example template for creating new services.
 * Each service function is documented with JSDoc comments.
 */
// ──────────────────────────────────────────────── Global Variables ───────────────────────────────────────────────────



// ───────────────────────────────────────────────────── Helpers ───────────────────────────────────────────────────────



//                                            ──────────── END ────────────



//                                            ──────────── END ────────────

// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────────── Main ────────────────────────────────────────────────────────
/**
 * A description of what this service does.
 *
 * @param input - Input object containing a number
 * @returns {Promise} The returned object
 *
 * @example
 * const result = An example usage:
 */
export async function service1({ value }) {

    try {

        // Stuff that might throw an error

        const values = [
            'value1',
            'value2',
            'value3'
        ]

        const placeholders = values.map(() => 'UUID_TO_BIN(?)').join(',');

        const results = await db.raw(`
            SELECT
            
                a.*,
                
                b.code AS table2code,
                b.name AS table2Name,
                b.status
                b.uuid
                
            FROM table1 a
            INNER JOIN table2 b ON b.uuid = a.table2Id
            WHERE a.code IN (${placeholders})
        `, values);


    } catch (error) {

        const eventLog = await logError(
            error,
            { template: value },
            'Primary API',
            'Here',
        )

        return {
            // code: statusCodes.UNKNOWN_ERROR,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };

    }
}

// BUGS:

// TODO:

// NOTES:

// ─────────────────────────────────────────────────── Service 2 ───────────────────────────────────────────────────────
/**
 * A description of what this service does.
 *
 * @param input - Input object containing a number
 * @returns {Promise} The returned object
 *
 * @example
 * const result = An example usage:
 */
export async function service2({ value }) {

    try {

        let query = await db.raw(`
            SELECT        
                    
                a.*,
        
                b.code AS table2Code,
                b.name AS table2Name,
                b.uuid AS table2Id,
        
                c.name AS table3Name,        
        
            FROM table1 a            
            LEFT JOIN table2 b ON b.uuid = a.table2Id
            LEFT JOIN table3 c ON c.uuid = b.table3Id
               
            WHERE a.uuid = UUID_TO_BIN('${value}')
        `);

        if ( !query ) {
            return {
                resCode: responseCodes.INTERNAL_SERVER_ERROR,
                msg: 'Classroom fetch failed'
            };
        }

    } catch (error) {

        const eventLog = await logError(
            error,
            { template: value },
            'Primary API',
            'Here',
        )

        return {
            // code: statusCodes.UNKNOWN_ERROR,
            resCode: responseCodes.BAD_REQUEST,
            msg: eventLog.msg
        };

    }

}

// BUGS:

// TODO: Add more services as needed ✅

// NOTES:

// ──────────────────────────────────────────────────── Export ─────────────────────────────────────────────────────────
/** Export as a grouped object */
export const template = {
    one: service1,
    two: service2
};

// BUGS:

// TODO:
//  [ ] Add support for more template options
//  [ ] Steal the Moon
//  [ ] Take over the world

// NOTES:
