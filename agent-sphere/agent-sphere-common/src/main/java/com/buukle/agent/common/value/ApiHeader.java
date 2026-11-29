package com.buukle.agent.common.value;

/** One outbound HTTP header; used instead of returning {@code Map<String,String>}. */
public record ApiHeader(String name, String value) {
}
