package com.buukle.agent.completions.dtvo;

import java.io.Serializable;

public record CompletionImage(String mimeType, String base64) implements Serializable {
    @Override public String toString() { return "[image]"; }
}
