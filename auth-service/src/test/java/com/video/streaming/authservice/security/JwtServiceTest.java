package com.video.streaming.authservice.security;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Collections;

import static org.junit.jupiter.api.Assertions.*;

class JwtServiceTest {

    private JwtService jwtService;
    private UserDetails userDetails;
    private final String SECRET_KEY = "my-super-secret-key-change-in-production-256bit-min-length";

    @BeforeEach
    void setUp() {
        jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "secretKey", SECRET_KEY);
        ReflectionTestUtils.setField(jwtService, "jwtExpiration", 86400000L); // 24 hours

        userDetails = new User("test@test.com", "password", Collections.emptyList());
    }

    @Test
    void generateToken_ShouldReturnValidToken() {
        String token = jwtService.generateToken(userDetails, "testuser");
        
        assertNotNull(token);
        assertFalse(token.isEmpty());
    }

    @Test
    void extractUsername_ShouldReturnCorrectEmail() {
        String token = jwtService.generateToken(userDetails, "testuser");
        String extractedEmail = jwtService.extractUsername(token);
        
        assertEquals("test@test.com", extractedEmail);
    }

    @Test
    void isTokenValid_WithValidToken_ShouldReturnTrue() {
        String token = jwtService.generateToken(userDetails, "testuser");
        
        assertTrue(jwtService.isTokenValid(token, userDetails));
    }

    @Test
    void isTokenValid_WithDifferentUser_ShouldReturnFalse() {
        String token = jwtService.generateToken(userDetails, "testuser");
        UserDetails differentUser = new User("other@test.com", "password", Collections.emptyList());
        
        assertFalse(jwtService.isTokenValid(token, differentUser));
    }

    @Test
    void isTokenExpired_WithExpiredToken_ShouldReturnFalseOrThrow() {
        // Set a very short expiration time for testing
        ReflectionTestUtils.setField(jwtService, "jwtExpiration", -1000L); // Negative expiration means it expires in the past
        
        assertThrows(io.jsonwebtoken.ExpiredJwtException.class, () -> {
            String expiredToken = jwtService.generateToken(userDetails, "testuser");
            jwtService.isTokenValid(expiredToken, userDetails);
        });
    }
}
