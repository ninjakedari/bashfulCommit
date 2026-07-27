import * as clack from "@clack/prompts";
import chalk from "chalk";

export type ReviewAction = "use" | "regenerate" | "edit" | "cancel";

export function intro(): void {
  clack.intro(chalk.bgGreen.black("bashfulcommit"));
}

export function outro(message: string): void {
  clack.outro(message);
}

export function showDifference(userMessage: string, generated: string): void {
  console.log();
  console.log(chalk.dim(" what you said: ") + chalk.blue(`"${userMessage}"`));
  console.log(chalk.dim(" what git sees: ") + chalk.green(`"${generated}"`));
  console.log();
}

export async function reviewMenu(): Promise<ReviewAction> {
  const choice = await clack.select({
    message: "Need Help?",
    options: [
      {
        value: "use",
        label: "Use as-is",
        hint: "Commit it",
      },
      {
        value: "regenerate",
        label: "Regenerate",
        hint: "try again",
      },
      { value: "edit", label: "Edit", hint: "can be better" },
      { value: "cancel", label: "Cancel", hint: "no" },
    ],
  });
  if(clack.isCancel(choice)) {
    return "cancel";
  }
  return choice as ReviewAction;
}

export async function editMessage(initialValue: string): Promise<string | symbol> {
    return clack.text({
        message: "Edit the commit message: ",
        initialValue,
        validate: (value) => {
            if (!value || value.trim().length === 0) {
                return "Commit message cannot be empty";
            }
        }
    });
}

export async function selectOptions(options: string[]): Promise<string | symbol> {
    return clack.select({
        message: "Pick:",
        options: options.map((n) => ({value: n, label: n}))
    })
}

export function isCancel(value: unknown) : boolean {
    return clack.isCancel(value);
}

export function cancelMessage(message: string): void {
    clack.cancel(message);
}

export const spinner = clack.spinner;
export const log = clack.log;