#!/usr/bin/env node
import fs from "fs";
import path from "path";
import { DEFAULT_PORT, startServer } from "./app";

type PackageInfo = {
    name: string;
    version: string;
};

type CliOptions = {
    help: boolean;
    version: boolean;
    port?: string;
};

// package.json is one level above dist/ - resolved from this file, not from the user's cwd.
function readPackageInfo(): PackageInfo {
    const packageJsonPath = path.join(__dirname, "..", "package.json");
    return JSON.parse(fs.readFileSync(packageJsonPath, "utf8"));
}

function printUsage(pkg: PackageInfo): void {
    console.log(`${pkg.name} v${pkg.version} - mock credit card processing REST API

Usage:
  ${pkg.name} [options]

Options:
  --port <number>   Port to listen on (default: PORT env var, then ${DEFAULT_PORT})
  --help, -h        Show this help
  --version, -v     Show the version

Examples:
  ${pkg.name}
  ${pkg.name} --port 4000
  PORT=4000 ${pkg.name}`);
}

function fail(message: string): never {
    console.error(`Error: ${message}`);
    console.error("Run with --help to see the available options.");
    process.exit(1);
}

function parseArgs(args: string[]): CliOptions {
    const options: CliOptions = { help: false, version: false };

    for (let i = 0; i < args.length; i++) {
        const arg = args[i];

        if (arg === "--help" || arg === "-h") options.help = true;
        else if (arg === "--version" || arg === "-v") options.version = true;
        else if (arg === "--port") {
            const value = args[i + 1];
            if (value === undefined || value.startsWith("-")) fail("--port needs a value, e.g. --port 4000");
            options.port = value;
            i++;
        }
        else if (arg.startsWith("--port=")) options.port = arg.slice("--port=".length);
        else fail(`Unknown option "${arg}"`);
    }

    return options;
}

function parsePort(value: string, source: string): number {
    const port = Number(value);
    if (!/^\d+$/.test(value) || port < 1 || port > 65535) fail(`${source} must be a number between 1 and 65535 (got "${value}")`);
    return port;
}

function resolvePort(options: CliOptions): number {
    if (options.port !== undefined) return parsePort(options.port, "--port");
    if (process.env.PORT) return parsePort(process.env.PORT, "PORT env var");
    return DEFAULT_PORT;
}

function printBanner(pkg: PackageInfo, port: number): void {
    const url = `http://localhost:${port}`;
    console.log(`
███    ██  ██████  ██████  ████████ ██   ██ ██     ██ ██ ███    ██ ██████
████   ██ ██    ██ ██   ██    ██    ██   ██ ██     ██ ██ ████   ██ ██   ██
██ ██  ██ ██    ██ ██████     ██    ███████ ██  █  ██ ██ ██ ██  ██ ██   ██
██  ██ ██ ██    ██ ██   ██    ██    ██   ██ ██ ███ ██ ██ ██  ██ ██ ██   ██
██   ████  ██████  ██   ██    ██    ██   ██  ███ ███  ██ ██   ████ ██████

 ██████ ██████  ███████ ██████  ██ ████████  ██████  █████  ██████  ██████
██      ██   ██ ██      ██   ██ ██    ██    ██      ██   ██ ██   ██ ██   ██
██      ██████  █████   ██   ██ ██    ██    ██      ███████ ██████  ██   ██
██      ██   ██ ██      ██   ██ ██    ██    ██      ██   ██ ██   ██ ██   ██
 ██████ ██   ██ ███████ ██████  ██    ██     ██████ ██   ██ ██   ██ ██████
__________________________________________________________________________

  ${pkg.name} v${pkg.version}
  Mock credit card API running at ${url}

  How it works:
    1. POST ${url}/api/get-payment-form
       Send the order details. You get back a payment form URL.
    2. Redirect your user's browser to that URL
       (GET ${url}/api/form/:sessionUid - valid for 5 minutes).
       They fill in the card form and are sent to your successUrl or failureUrl.
    3. If the payment is approved, a signed webhook is POSTed to your domainUrl
       (after webhookDelay ms). Verify it with your secret.

  Press Ctrl+C to stop
`);
}

function main(): void {
    const pkg = readPackageInfo();
    const options = parseArgs(process.argv.slice(2));

    if (options.help) {
        printUsage(pkg);
        return;
    }
    if (options.version) {
        console.log(pkg.version);
        return;
    }

    const port = resolvePort(options);
    const server = startServer(port);

    server.on("listening", () => printBanner(pkg, port));

    server.on("error", (err: NodeJS.ErrnoException) => {
        if (err.code === "EADDRINUSE") {
            console.error(`Port ${port} is already in use.`);
            console.error(`Stop whatever is using it, or pick another port: ${pkg.name} --port ${port + 1}`);
        }
        else if (err.code === "EACCES") {
            console.error(`No permission to use port ${port}. Try a port above 1024: ${pkg.name} --port ${DEFAULT_PORT}`);
        }
        else {
            console.error(`Could not start the server: ${err.message}`);
        }
        process.exit(1);
    });

    let shuttingDown = false;
    const shutdown = (signal: string): void => {
        if (shuttingDown) return;
        shuttingDown = true;
        console.log(`\nReceived ${signal}, shutting down...`);

        server.close(() => process.exit(0));
        // Drop idle keep-alive connections so close() doesn't hang.
        server.closeAllConnections();
        // Safety net in case something still holds the server open.
        setTimeout(() => process.exit(0), 3000).unref();
    };

    process.on("SIGINT", () => shutdown("SIGINT"));
    process.on("SIGTERM", () => shutdown("SIGTERM"));
}


main();

