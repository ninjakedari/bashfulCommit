import {execa} from 'execa';

export class NotAGitRepoError extends Error {
    constructor() {
        super("not a git repo or any of the parent directories");
        this.name = "NotAGitRepoError";
    }
}

export class NothingStagedError extends Error {
    constructor() {
        super("nothing staged, please 'git add'");
        this.name = "NothingStagedError";
    }
}

export async function isGitRepo(): Promise<boolean> {
    try {
        await execa("git", ["rev-parse", "--is-inside-work-tree"]);
        return true;
    } catch (error) {
        return false
    }
}

export async function getStagedDiff(): Promise<string> {
    if(!(await  isGitRepo()) ) {
        throw new NotAGitRepoError();
    }

    const {stdout} = await execa("git", ["diff", "--cached"]);
    return stdout;
}

export async function hasStagedChanges(): Promise<boolean> {
    const diff = await getStagedDiff();
    return diff.trim().length > 0;
}

export async function commit(message: string): Promise<void> {
    await execa("git", ["commit", "-m", message]);
}

export async function getStagedFiles(): Promise<string[]> {
    const {stdout} = await execa("git", ["diff", "--cached", "--name-status"]);
    return stdout.split("\n").filter(Boolean);
}