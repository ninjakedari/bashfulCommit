import Conf from "conf"

interface BashfulCommitConfig {
    GROQ_API_KEY?: string;
}

const config = new Conf<BashfulCommitConfig> ({
    projectName: "bashfulCommit",
});

export function setConfigValue(key: keyof BashfulCommitConfig, value: string): void {
    config.set(key, value);
}

export function getConfigValue(key: keyof BashfulCommitConfig): string | undefined {
    return config.get(key);
}

export function getApiKey(): string | undefined {
    return process.env.GROQ_API_KEY ?? getConfigValue("GROQ_API_KEY");
}

export function getConfigPath(): string {
    return config.path;
}