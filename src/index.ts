#!/usr/bin/env node

import chalk from "chalk";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { generateCommitMessages, MissingApiKeyError } from "./ai.js";
import { getConfigPath, getConfigValue, setConfigValue } from "./config.js";
import { commit, getStagedDiff, hasStagedChanges, isGitRepo, NotAGitRepoError, NothingStagedError } from "./isGit.js";
import { getRandomMessage } from "./spinner.js";
import * as ui from "./ui.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const PACKAGE = JSON.parse(
  readFileSync(join(__dirname, "..", "package.json"), "utf-8"),
);
const VERSION = PACKAGE.version as string;

const HELP_TEXT = `
${chalk.bold("bashfulCommit")} (${chalk.dim("bc")})

${chalk.bold("USAGE")}
    bc "<your message>"
    bc

${chalk.bold("OPTIONS")}
    -g, --generate <n>                   generate <n> options and pick one
    -t, --type <style>                   "conventional" for stricter spec (adds scopes)
    -d, --dry-run                        print the message, don't commit anything
    -v, --version                        print the version
    -h, --help                           print this message

${chalk.dim("note: commits already use feat:/fix:/chore: etc by default")}

${chalk.bold("CONFIG")}
    bc config set GROQ_API_KEY=<key>    save your groq api key
    bc config get GROQ_API_KEY          check what key is saved

${chalk.bold("EXAMPLES")}
    git add .
    bc "button color changed"
    bc --dry-run "fixed it"

get a free Groq API key at ${chalk.underline("https://console.groq.com/keys")}
`;

interface ParseArgs {
  message: string | null;
  generate: number;
  conventional: boolean;
  dryRun: boolean;
  showVersion: boolean;
  showHelp: boolean;
  configCommand: string[] | null;
}

function parseArgs(arg: string[]): ParseArgs {
  const args = [...arg];
  const result: ParseArgs = {
    message: null,
    generate: 1,
    conventional: false,
    dryRun: false,
    showVersion: false,
    showHelp: false,
    configCommand: null,
  };

  if (args[0] === "config") {
    result.configCommand = args.slice(1);
    return result;
  }

  const positional: string[] = [];

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    switch (arg) {
      case "-v":
      case "--version":
        result.showVersion = true;
        break;
      case "-h":
      case "--help":
        result.showHelp = true;
        break;
      case "-d":
      case "--dryRun":
        result.dryRun = true;
        break;
      case "-t":
      case "--type": {
        const value = args[++i];
        if (value === "conventional") result.conventional = true;
        break;
      }
      case "-g":
      case "--generate": {
        const value = args[++i];
        // Converting string to integer avoiding octal surprises
        const n = parseInt(value, 10);
        result.generate = Number.isNaN(n) || n < 1 ? 1 : n;
        break;
      }
      default:
        if (arg.startsWith("--type=")) {
          if (arg.split("=")[1] === "conventional") result.conventional = true;
        } else if (arg.startsWith("--generate=")) {
          const n = parseInt(arg.split("=")[1], 10);
          result.generate = Number.isNaN(n) || n < 1 ? 1 : n;
        } else if (!arg.startsWith("-")) {
          positional.push(arg);
        }
        break;
    }
  }
  if (positional.length > 0) {
    result.message = positional.join(" ");
  }
  return result;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  if (args.configCommand) {
    await handleCommand(args.configCommand);
    return;
  }

  if (args.showVersion) {
    console.log(VERSION);
    return;
  }
  if (args.showHelp) {
    console.log(HELP_TEXT);
    return;
  }

  ui.intro();

  if(!(await isGitRepo())) {
    ui.log.error("Invalid Git Repo")
    ui.outro(chalk.red("aborted"));
    process.exitCode = 1;
    return;
  }

  if(!(await hasStagedChanges())) {
    ui.log.error("Nothing Staged. Run `git add`");
    ui.outro(chalk.red("aborted"));
    process.exitCode = 1;
    return;
  }

  let bcMessage = args.message;
  if(!bcMessage) {
    bcMessage = await prompt();
    if(bcMessage === null || bcMessage.length === 0) {
        ui.cancelMessage("Cancelled");
        return;
    }
  }

  const diff = await getStagedDiff();
  let generated: string[] = [];
  const spin = ui.spinner();
  spin.start(getRandomMessage());

  try {
    generated = await generateCommitMessages({
        userMessage: bcMessage,
        conventional: args.conventional,
        count: args.generate,
        diff
    });
    spin.stop();
  } catch (err) {
    spin.stop();
    if(err instanceof MissingApiKeyError) {
        ui.log.error(err.message);
    } else {
        ui.log.error(`groq call failed: ${(err as Error).message}`);
    }
    ui.outro(chalk.red("Aborted"));
    process.exitCode = 1;
    return;
  }

  if(generated.length === 0) {
    ui.log.error("Message not generated");
    ui.outro(chalk.red("Aborted"));
    process.exitCode = 1;
    return;
  }

  let finalMessage: string;
  if(generated.length > 1) {
    ui.showDifference(bcMessage, generated[0]);
    for(const msg of generated.slice(1)) {
        console.log(chalk.blue("consider: ") + chalk.green(`"${msg}"`))
    }
    console.log();

    const selected = await ui.selectOptions(generated);
    if(ui.isCancel(selected)) {
        ui.cancelMessage("cancelled selection");
        return;
    }
    finalMessage = selected as string;
  } else {
    finalMessage = generated[0];
  }

  while(true) {
    ui.showDifference(bcMessage, finalMessage);
    if(args.dryRun) {
        ui.outro(chalk.blue("dry run, nothing commited"));
        return;
    }
    const action = await ui.reviewMenu();

    if(action === "use") {
        break;
    }

    if(action === "regenerate") {
        const spinner = ui.spinner();
        spinner.start(getRandomMessage());
        try {
            const [newMessage] = await generateCommitMessages({
                userMessage: bcMessage,
                diff,
                conventional: args.conventional,
                count: 1
            });
            spinner.stop();
            finalMessage = newMessage ?? finalMessage;
        } catch (error) {
            spinner.stop();
            ui.log.error(`groq call failed: ${(error as Error).message}`);
        }
        continue;
    }

    if(action === "edit") {
        const edited = await ui.editMessage(finalMessage);
        if(ui.isCancel(edited)) {
            ui.cancelMessage("cancelled edit option");
            return;
        }
        finalMessage = (edited as string).trim();
        continue;
    }
    ui.cancelMessage("Cancelled");
    return;
  }

  try {
    await commit(finalMessage);
    ui.outro(chalk.greenBright("✅ Committed"));
  } catch (error) {
    ui.log.error(`git commit failed: ${error as Error}.message`);
    ui.outro(chalk.red("Cancelled"));
    process.exitCode = 1;
  }
}

async function handleCommand(args: string[]): Promise<void> {
  const [action, c] = args;

  if (action === "set") {
    if (!c || !c.includes("=")) {
      console.log(
        chalk.green("usage: bc config set GROQ_API_KEY=your-key-here"),
      );
      process.exitCode = 1;
      return;
    }
    const [key, ...rest] = c.split("=");
    const value = rest.join("=");

    if (key !== "GROQ_API_KEY") {
      console.log(chalk.red(`unknown config key: ${key}`));
      process.exitCode = 1;
      return;
    }

    setConfigValue("GROQ_API_KEY", value);
    console.log(chalk.greenBright("✅"));
    return;
  }

  if (action === "get") {
    const key = c;

    if (key !== "GROQ_API_KEY") {
      console.log(chalk.red(`unknown config key: ${key}`));
      process.exitCode = 1;
      return;
    }

    const value = getConfigValue("GROQ_API_KEY");
    if (!value) {
      console.log(chalk.red("Groq value not set"));
    } else {
      const secret =
        value.length > 8 ? `${value.slice(0, 4)}...${value.slice(-4)}` : "****";
      console.log(secret);
    }
    console.log(chalk.blue(`(stored in ${getConfigPath()})`));
    return;
  }

  console.log(chalk.red(`unknown config command: ${action ?? ""}`));
  console.log(chalk.yellow("try: bc config set GROQ_API_KEY=<key> or bc config get GROQ_API_KEY"));
  process.exitCode = 1;
}


async function prompt(): Promise<string | null> {
    const value = await ui.editMessage("");
    if(ui.isCancel(value)) return null;
    return (value as string).trim();
}

main().catch((error) => {
    if(error instanceof NotAGitRepoError || error instanceof NothingStagedError) {
        console.error(chalk.red(error.message));
    } else {
        console.error(chalk.red("Error Message: " + error));
    }
    process.exitCode = 1
})