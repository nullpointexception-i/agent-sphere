package com.buukle.agent.instance.service;

import com.buukle.agent.instance.dtvo.vo.AuthIntrospectVO;

/** Resolves an opaque user token into identity claims for trusted internal services. */
public interface AuthIntrospectService {

    AuthIntrospectVO introspect(String token);
}
