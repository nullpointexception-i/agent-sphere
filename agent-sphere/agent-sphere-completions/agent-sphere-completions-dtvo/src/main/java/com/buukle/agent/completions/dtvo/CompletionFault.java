package com.buukle.agent.completions.dtvo;

public final class CompletionFault extends RuntimeException {
    public final int status;
    public final boolean retryable;

    public CompletionFault(int status, String code) {
        super(code);
        this.status = status;
        this.retryable = status == 429 || status == 503 || "IN_PROGRESS".equals(code);
    }
}
