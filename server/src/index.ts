import { Application } from './app';
import { HTTP_SERVER } from './config';

/**
 * Entry point for the Dakiya application.
 * This function initializes and starts the application server.
 */
function start() {
    // Logging the application startup banner to the console
    console.log('');
    console.log(`\u001b[32m  ***************************************`);
    console.log(`\u001b[32m  *                                     *`);
    console.log(`\u001b[32m  *          Welcome to Dakiya          *`);
    console.log(`\u001b[32m  *                                     *`);
    console.log(`\u001b[32m  ***************************************`);
    console.log('');

    // Staring the application with the HTTP_SERVER configuration
    Application.run({ ...HTTP_SERVER });
}

start();
