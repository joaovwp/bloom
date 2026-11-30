import turtle
import math

def coracao():
    t = turtle.Turtle()
    t.speed(0)
    t.hideturtle()
    turtle.bgcolor('black')
    
    t.color('red')
    t.pensize(2)
    
    palavra = "I love you"
    
    for angle in range(0, 360, 5):
        rad = math.radians(angle)
        x = 16 * (math.sin(rad) ** 3)
        y = 13 * math.cos(rad) - 5 * math.cos(2 * rad) - 2 * math.cos(3 * rad) - math.cos(4 * rad)
        
        t.penup()
        t.goto(x * 10, y * 10)
        t.pendown()
        t.write(palavra, align='center', font=('Arial', 12, 'bold'))
    
    turtle.done()

if __name__ == '__main__':
    coracao()
