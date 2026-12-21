#include <stdio.h>
#include <stdlib.h>
#include <conio.h>      // for kbhit() and getch()
#include <windows.h>    // for Sleep() and system("cls")
#include <time.h>

#define WIDTH 40
#define HEIGHT 20
#define MAX_LENGTH 100

int gameOver;
int score;
int x, y;               // snake head
int fruitX, fruitY;
int tailX[MAX_LENGTH], tailY[MAX_LENGTH];
int nTail;
enum Direction { STOP = 0, LEFT, RIGHT, UP, DOWN };
enum Direction dir;

void Setup() {
    gameOver = 0;
    dir = STOP;
    x = WIDTH / 2;
    y = HEIGHT / 2;
    srand(time(NULL));
    fruitX = rand() % WIDTH;
    fruitY = rand() % HEIGHT;
    score = 0;
    nTail = 0;
}

void Draw() {
    system("cls");      // clear screen (Windows)

    // Top border
    for (int i = 0; i < WIDTH + 2; i++) printf("#");
    printf("\n");

    for (int i = 0; i < HEIGHT; i++) {
        for (int j = 0; j < WIDTH; j++) {
            if (j == 0) printf("#");

            if (i == y && j == x)
                printf("O");          // Head
            else if (i == fruitY && j == fruitX)
                printf("F");          // Food
            else {
                int print = 0;
                for (int k = 0; k < nTail; k++) {
                    if (tailX[k] == j && tailY[k] == i) {
                        printf("o");
                        print = 1;
                    }
                }
                if (!print) printf(" ");
            }

            if (j == WIDTH - 1) printf("#");
        }
        printf("\n");
    }

    // Bottom border
    for (int i = 0; i < WIDTH + 2; i++) printf("#");
    printf("\n");

    printf("Score: %d\n", score);
    printf("Controls: W A S D | X to Quit\n");
}

void Input() {
    if (_kbhit()) {
        switch (_getch()) {
            case 'a': case 'A':
                if (dir != RIGHT) dir = LEFT;
                break;
            case 'd': case 'D':
                if (dir != LEFT) dir = RIGHT;
                break;
            case 'w': case 'W':
                if (dir != DOWN) dir = UP;
                break;
            case 's': case 'S':
                if (dir != UP) dir = DOWN;
                break;
            case 'x': case 'X':
                gameOver = 1;
                break;
        }
    }
}

void Logic() {
    int prevX = tailX[0];
    int prevY = tailY[0];
    int prev2X, prev2Y;
    tailX[0] = x;
    tailY[0] = y;

    for (int i = 1; i < nTail; i++) {
        prev2X = tailX[i];
        prev2Y = tailY[i];
        tailX[i] = prevX;
        tailY[i] = prevY;
        prevX = prev2X;
        prevY = prev2Y;
    }

    switch (dir) {
        case LEFT:  x--; break;
        case RIGHT: x++; break;
        case UP:    y--; break;
        case DOWN:  y++; break;
        default: break;
    }

    // Wall collision
    if (x >= WIDTH || x < 0 || y >= HEIGHT || y < 0)
        gameOver = 1;

    // Self collision
    for (int i = 0; i < nTail; i++) {
        if (tailX[i] == x && tailY[i] == y)
            gameOver = 1;
    }

    // Eat food
    if (x == fruitX && y == fruitY) {
        score += 10;
        fruitX = rand() % WIDTH;
        fruitY = rand() % HEIGHT;
        nTail++;
    }
}

int main() {
    Setup();

    while (!gameOver) {
        Draw();
        Input();
        Logic();
        Sleep(100);     // Speed control (lower = faster)
    }

    system("cls");
    printf("\n\n========== GAME OVER ==========\n");
    printf("Final Score: %d\n", score);
    printf("Press any key to exit...\n");
    _getch();

    return 0;
}